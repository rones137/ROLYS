import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Copy, Lock, LogOut, Pause, Play, Send, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { canTierAccess } from '../shared/entitlements';
import type { MediaDetail, WatchPartyDoc } from '../types/anivora';

interface WatchPartyViewProps {
  seedMedia?: MediaDetail | null;
}

interface ChatMessage {
  id: string;
  uid: string;
  name: string;
  text: string;
  timestamp: string;
}

interface Participant {
  uid: string;
  name: string;
  isHost: boolean;
}

const SHOWCASE_HLS = 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8';

export function WatchPartyView({ seedMedia }: WatchPartyViewProps) {
  const {
    firebaseUser,
    isEmailVerified,
    userPublic,
    isAdmin,
    isSuspended,
    isRestricted,
    systemSettings,
    effectiveTier,
    entitlement,
    openAuthModal,
    openUpgradeModal,
    getIdToken,
  } = useAuth();
  const canHostParty = Boolean(
    entitlement?.limits.watchPartyHosting ?? canTierAccess(effectiveTier, 'PREMIUM')
  );
  const [parties, setParties] = useState<WatchPartyDoc[]>([]);
  const [activeParty, setActiveParty] = useState<WatchPartyDoc | null>(null);

  const [roomTitle, setRoomTitle] = useState(
    seedMedia ? `${seedMedia.title} Watch Party` : 'Evening Eclipse Screening'
  );
  const [mediaTitle, setMediaTitle] = useState(
    seedMedia ? seedMedia.title : 'Authorized Showcase Screening'
  );

  const [participants, setParticipants] = useState<Participant[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [floatingReaction, setFloatingReaction] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [partyNotice, setPartyNotice] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  useEffect(() => {
    if (seedMedia) {
      setRoomTitle(`${seedMedia.title} Watch Party`);
      setMediaTitle(seedMedia.title);
    }
  }, [seedMedia?.id, seedMedia?.title]);

  useEffect(() => {
    const toMs = (ts: unknown) =>
      ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function'
        ? (ts as { toMillis: () => number }).toMillis()
        : 0;

    const unsub = onSnapshot(
      query(collection(db, 'watchParties'), where('status', 'in', ['WAITING', 'LIVE'])),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WatchPartyDoc, 'id'> & { createdAt?: unknown }),
        }));
        list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setParties(list);

        const invitePartyId = new URLSearchParams(window.location.search).get('party');
        if (invitePartyId) {
          const matched = list.find((p) => p.id === invitePartyId);
          if (matched) {
            setActiveParty((curr) => curr || matched);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'watchParties')
    );
    return () => unsub();
  }, []);

  // Connect WebSocket & HLS when joining a room
  useEffect(() => {
    if (!activeParty || !firebaseUser || !userPublic) return;

    setPartyNotice(null);
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/watch-party`);
    wsRef.current = ws;

    ws.onopen = () => {
      void (async () => {
        const token = await getIdToken();
        if (!token || ws.readyState !== WebSocket.OPEN) {
          setPartyNotice('Authentication token unavailable for Watch Party live sync.');
          return;
        }
        ws.send(
          JSON.stringify({
            type: 'join',
            token,
            roomId: activeParty.id,
            name: userPublic.username,
          })
        );
      })();
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(String(event.data));
        if (payload.type === 'participants') {
          setParticipants(payload.participants || []);
        } else if (payload.type === 'sync_state' && videoRef.current) {
          if (Math.abs(videoRef.current.currentTime - payload.playbackTimeSec) > 1.5) {
            videoRef.current.currentTime = payload.playbackTimeSec;
          }
          if (payload.isPlaying && videoRef.current.paused) {
            void videoRef.current.play().catch(() => {});
          } else if (!payload.isPlaying && !videoRef.current.paused) {
            videoRef.current.pause();
          }
        } else if (payload.type === 'chat') {
          setMessages((prev) => [...prev.slice(-60), payload as ChatMessage]);
        } else if (payload.type === 'reaction') {
          setFloatingReaction(`${payload.name}: ${payload.emoji}`);
          setTimeout(() => setFloatingReaction(null), 2400);
        } else if (payload.type === 'error' && payload.message) {
          setPartyNotice(String(payload.message));
        }
      } catch {
        // Ignore malformed packets
      }
    };

    const video = videoRef.current;
    if (video) {
      if (Hls.isSupported()) {
        const hls = new Hls();
        hlsRef.current = hls;
        hls.loadSource(SHOWCASE_HLS);
        hls.attachMedia(video);
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = SHOWCASE_HLS;
      }
    }

    return () => {
      ws.close();
      wsRef.current = null;
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeParty?.id, firebaseUser?.uid]);

  const handleCreateParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userPublic) return;
    const hostUid = firebaseUser?.uid || userPublic.uid;
    if (!firebaseUser) {
      setPartyNotice(
        'Owner unlock can join live parties. Hosting new Firestore rooms still needs a Firebase-linked session.'
      );
      return;
    }
    if (!canHostParty) {
      openUpgradeModal({
        title: 'Watch Party Hosting Requires Premium',
        message:
          'Hosting synchronized Watch Party rooms is included with Premium and Ultimate memberships. You can still join any active party hosted by friends.',
        currentTier: effectiveTier,
        requiredTier: 'PREMIUM',
        reasonCode: 'WATCH_PARTY_HOST_LOCKED',
      });
      return;
    }
    const partyId = `wp-${Date.now()}`;
    const docData = {
      hostUid,
      hostName: userPublic.username,
      title: roomTitle.trim().slice(0, 115),
      mediaId: seedMedia?.id || 1,
      mediaTitle: mediaTitle.trim().slice(0, 190),
      episodeNumber: 1,
      authorizedSourceId: 'anivora-showcase-hls',
      status: 'LIVE' as const,
      playbackTimeSec: 0,
      isPlaying: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'watchParties', partyId), docData);
      setPartyNotice(null);
      setActiveParty({
        id: partyId,
        hostUid: docData.hostUid,
        hostName: docData.hostName,
        title: docData.title,
        mediaId: docData.mediaId,
        mediaTitle: docData.mediaTitle,
        episodeNumber: 1,
        authorizedSourceId: docData.authorizedSourceId,
        status: 'LIVE',
        playbackTimeSec: 0,
        isPlaying: false,
      });
    } catch (err) {
      setPartyNotice('Unable to create Watch Party right now. Please try again.');
      console.error(err);
    }
  };

  const broadcastHostSync = async (isPlaying: boolean) => {
    if (!activeParty || !videoRef.current) return;
    const playbackTimeSec = Math.floor(videoRef.current.currentTime || 0);
    if (isPlaying) {
      await videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.pause();
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({
          type: 'sync_state',
          isPlaying,
          playbackTimeSec,
        })
      );
    }
    try {
      await updateDoc(doc(db, 'watchParties', activeParty.id), {
        isPlaying,
        playbackTimeSec,
        updatedAt: serverTimestamp(),
      });
    } catch {
      setPartyNotice('Playback synced via WebSocket, but failed to persist room timestamp.');
    }
  };

  const sendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || wsRef.current?.readyState !== WebSocket.OPEN) return;
    wsRef.current.send(JSON.stringify({ type: 'chat', text: chatInput.trim() }));
    setChatInput('');
  };

  const sendReaction = (emoji: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'reaction', emoji }));
    }
  };

  const leaveParty = async () => {
    if (activeParty && firebaseUser?.uid === activeParty.hostUid) {
      try {
        await updateDoc(doc(db, 'watchParties', activeParty.id), {
          status: 'ENDED',
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Non-fatal cleanup
      }
    }
    setActiveParty(null);
    setMessages([]);
    setParticipants([]);
    setPartyNotice(null);
  };

  if (!systemSettings.watchPartiesEnabled && !isAdmin) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-3">
        <Users className="w-9 h-9 text-[#E21B3C] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">Watch Parties Paused</h1>
        <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
          Watch Party room creation and live sessions are temporarily disabled by platform administrators.
        </p>
      </div>
    );
  }

  const isSignedIn = Boolean(firebaseUser || userPublic);
  if (!isSignedIn || (firebaseUser && !isEmailVerified)) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-4">
        <Users className="w-9 h-9 text-[#E21B3C] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">Watch Parties</h1>
        <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
          {firebaseUser && !isEmailVerified
            ? 'Verify your email address to host or join synchronized watch parties.'
            : 'Sign in or register to host or join synchronized watch parties with live playback sync, chat, and reactions on authorized streams.'}
        </p>
        <button
          type="button"
          onClick={() =>
            openAuthModal(firebaseUser && !isEmailVerified ? 'verify' : 'signin')
          }
          className="px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
        >
          {firebaseUser && !isEmailVerified
            ? 'Verify Email to Continue'
            : 'Sign In / Register'}
        </button>
      </div>
    );
  }

  if (isSuspended || isRestricted) {
    return (
      <div className="bg-[#101018] border border-[#E21B3C]/40 rounded-xl p-10 text-center space-y-3">
        <Users className="w-9 h-9 text-[#FF3655] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">Watch Party Access Restricted</h1>
        <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
          {userPublic?.moderationNote ||
            'Your account is currently under a moderation restriction. Visit Profile to submit a support appeal.'}
        </p>
      </div>
    );
  }

  if (activeParty) {
    const sessionUid = firebaseUser?.uid || userPublic?.uid || '';
    const isHost = Boolean(sessionUid) && activeParty.hostUid === sessionUid;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 bg-[#101018] border border-white/[0.08] rounded-xl p-4">
          <div>
            <p className="text-xs text-[#FF3655] font-medium">
              Authorized Open-License Showcase Sync · Host: {activeParty.hostName}
            </p>
            <h1 className="font-display text-lg font-semibold text-[#F5F5F7]">
              {activeParty.title}
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const inviteUrl = `${window.location.origin}/?party=${encodeURIComponent(activeParty.id)}`;
                void navigator.clipboard?.writeText(inviteUrl);
                setCopiedId(activeParty.id);
                setTimeout(() => setCopiedId(null), 2000);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7]"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedId === activeParty.id ? 'Invite Copied' : 'Copy Invite'}
            </button>
            <button
              type="button"
              onClick={() => void leaveParty()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7]"
            >
              <LogOut className="w-3.5 h-3.5" />
              {isHost ? 'End Party' : 'Leave Party'}
            </button>
          </div>
        </div>

        {partyNotice && (
          <div className="bg-[#230910] border border-[#E21B3C]/50 rounded-lg px-4 py-2.5 text-xs text-[#F5F5F7]">
            {partyNotice}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Synchronized Player */}
          <div className="lg:col-span-2 space-y-3">
            <div className="relative bg-black rounded-xl overflow-hidden border border-white/10">
              <video ref={videoRef} className="w-full aspect-video" playsInline controls={isHost} />
              {floatingReaction && (
                <div className="absolute top-4 right-4 bg-[#08080D]/85 border border-white/15 px-3 py-1.5 rounded-lg text-sm text-[#F5F5F7]">
                  {floatingReaction}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#101018] border border-white/[0.08] rounded-xl p-3">
              {isHost ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void broadcastHostSync(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7]"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Host Play & Sync
                  </button>
                  <button
                    type="button"
                    onClick={() => void broadcastHostSync(false)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7]"
                  >
                    <Pause className="w-3.5 h-3.5" />
                    Host Pause
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#A1A1AA]">
                  Playback is synchronized by host ({activeParty.hostName}).
                </p>
              )}

              <div className="flex items-center gap-1.5">
                {['🔥', '❤️', '😮', '👏', '😭'].map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => sendReaction(emoji)}
                    className="w-8 h-8 rounded-lg bg-[#171720] hover:bg-[#B11226]/40 border border-white/10 text-sm"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Participants & Live Chat */}
          <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-4 flex flex-col h-[460px]">
            <div className="border-b border-white/[0.06] pb-3 mb-3">
              <p className="text-xs font-semibold text-[#F5F5F7]">
                Participants ({participants.length})
              </p>
              <p className="text-xs text-[#A1A1AA] truncate mt-0.5">
                {participants.map((p) => (p.isHost ? `${p.name} (Host)` : p.name)).join(', ') ||
                  'Connecting...'}
              </p>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {messages.map((msg) => (
                <div key={msg.id} className="bg-[#171720] rounded-lg px-3 py-2">
                  <p className="text-[11px] font-medium text-[#FF3655]">{msg.name}</p>
                  <p className="text-xs text-[#F5F5F7] break-words">{msg.text}</p>
                </div>
              ))}
            </div>

            <form onSubmit={sendChat} className="pt-3 mt-3 border-t border-white/[0.06] flex gap-2">
              <input
                type="text"
                maxLength={280}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Message party..."
                className="flex-1 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
              <button
                type="submit"
                className="px-3 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7]"
                aria-label="Send chat"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="border-b border-white/[0.06] pb-4">
        <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
          Watch Parties
        </h1>
        <p className="text-sm text-[#A1A1AA] mt-1">
          Synchronized group viewing rooms over WebSockets using authorized streams
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleCreateParty}
          className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-4 h-fit"
        >
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">Create Watch Party</h2>
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Party Room Title</label>
            <input
              type="text"
              required
              value={roomTitle}
              onChange={(e) => setRoomTitle(e.target.value)}
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
            />
          </div>
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Featured Screening Title</label>
            <input
              type="text"
              required
              value={mediaTitle}
              onChange={(e) => setMediaTitle(e.target.value)}
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
            />
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Rooms sync the authorized open-license HLS showcase stream unless a licensed provider key is configured.
          </p>
          {!canHostParty && (
            <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-lg p-3 text-xs text-[#F5F5F7] flex items-start gap-2">
              <Lock className="w-3.5 h-3.5 text-[#FF3655] shrink-0 mt-0.5" />
              <span>
                Hosting requires <span className="font-semibold">Premium</span> or{' '}
                <span className="font-semibold">Ultimate</span>. Joining rooms stays open to your{' '}
                {effectiveTier} plan.
              </span>
            </div>
          )}
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
          >
            {!canHostParty && <Lock className="w-3.5 h-3.5" />}
            {canHostParty ? 'Launch Room' : 'Unlock Hosting with Premium'}
          </button>
        </form>

        <div className="lg:col-span-2 space-y-3">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">Active Rooms</h2>
          {parties.length === 0 ? (
            <div className="bg-[#101018] border border-white/[0.06] rounded-xl p-8 text-center text-sm text-[#A1A1AA]">
              No active watch parties right now. Create one to invite friends.
            </div>
          ) : (
            parties.map((party) => (
              <div
                key={party.id}
                className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="text-xs text-[#FF3655] font-medium">
                    {party.status} · Host: {party.hostName}
                  </p>
                  <h3 className="font-display text-base font-semibold text-[#F5F5F7] mt-0.5">
                    {party.title}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {party.mediaTitle} · Episode {party.episodeNumber}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveParty(party)}
                  className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
                >
                  Join Room
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
