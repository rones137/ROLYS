import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  AlertTriangle,
  Bookmark,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  EyeOff,
  Heart,
  KeyRound,
  LifeBuoy,
  Lock,
  LogOut,
  Mail,
  MailCheck,
  Play,
  RefreshCw,
  Send,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  Users,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { AVATAR_PRESETS, BANNER_PRESETS, ANIVORA_ASSETS } from '../constants/assets';
import { useAuth, validatePasswordStrength, validateUsernameFormat } from '../context/AuthContext';
import { getTierDefinition } from '../shared/entitlements';
import { BillingSettingsSection } from './BillingSettingsSection';
import type { LibraryEntryDoc, MediaType, SupportTicketDoc } from '../types/anivora';

interface ProfileViewProps {
  onOpenMedia?: (type: MediaType, id: number, mode: 'detail' | 'watch' | 'reader') => void;
}

function formatAccountDate(firestoreTs: unknown, metadataTime?: string): string {
  if (
    firestoreTs &&
    typeof firestoreTs === 'object' &&
    'toDate' in firestoreTs &&
    typeof (firestoreTs as { toDate: () => Date }).toDate === 'function'
  ) {
    return (firestoreTs as { toDate: () => Date }).toDate().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (metadataTime) {
    const parsed = new Date(metadataTime);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    }
  }
  return 'Active Account';
}

function formatDurationSec(sec?: number): string | null {
  if (!sec || sec <= 0) return null;
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

async function processAvatarUpload(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please upload a JPG, PNG, or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Image file must be smaller than 5 MB.');
  }

  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Unable to decode selected image.'));
      el.src = bitmapUrl;
    });

    const size = 160;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas image processing unavailable.');

    const srcMin = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = Math.max(0, (img.naturalWidth - srcMin) / 2);
    const sy = Math.max(0, (img.naturalHeight - srcMin) / 2);
    ctx.drawImage(img, sx, sy, srcMin, srcMin, 0, 0, size, size);

    for (const [mime, quality] of [
      ['image/webp', 0.82],
      ['image/jpeg', 0.82],
      ['image/jpeg', 0.65],
    ] as const) {
      const encoded = canvas.toDataURL(mime, quality);
      if (encoded.length <= 42000 && encoded.startsWith('data:image/')) {
        return encoded;
      }
    }
    throw new Error('Image is still too detailed after compression. Choose a simpler photo.');
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export function ProfileView({ onOpenMedia }: ProfileViewProps) {
  const {
    firebaseUser,
    isEmailVerified,
    hasPasswordProvider,
    userPublic,
    userPrivate,
    profiles,
    activeProfile,
    library,
    isAdmin,
    isPrimaryAdmin,
    isSuspended,
    isRestricted,
    effectiveTier,
    entitlement,
    signedInEmail,
    openAuthModal,
    signIn,
    signOut,
    resendVerificationEmail,
    refreshVerificationStatus,
    changePassword,
    updatePublicProfile,
    updatePrivacySettings,
    createSubProfile,
    switchSubProfile,
    upsertLibraryItem,
    submitSupportTicket,
    exportAccountData,
    deleteUserAccountData,
  } = useAuth();
  const isSignedIn = Boolean(firebaseUser || userPublic);
  const isOwnerUnlock = Boolean(userPublic && !firebaseUser && isPrimaryAdmin);

  const [displayName, setDisplayName] = useState(
    userPublic?.displayName || userPublic?.username || ''
  );
  const [username, setUsername] = useState(userPublic?.username || '');
  const [bio, setBio] = useState(userPublic?.bio || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileKids, setNewProfileKids] = useState(false);
  const [newProfilePin, setNewProfilePin] = useState('');
  const [pinPromptId, setPinPromptId] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Change password state
  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmNewPw, setConfirmNewPw] = useState('');
  const [showPwFields, setShowPwFields] = useState(false);
  const [updatingPw, setUpdatingPw] = useState(false);

  // Activity hub tab
  const [activityTab, setActivityTab] = useState<'history' | 'watchlist' | 'favorites'>('history');

  const [tickets, setTickets] = useState<SupportTicketDoc[]>([]);
  const [ticketCategory, setTicketCategory] = useState<SupportTicketDoc['category']>('ACCOUNT');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  useEffect(() => {
    if (userPublic) {
      setDisplayName(userPublic.displayName || userPublic.username || '');
      setUsername(userPublic.username || '');
      setBio(userPublic.bio || '');
    }
  }, [userPublic?.uid, userPublic?.displayName, userPublic?.username, userPublic?.bio]);

  useEffect(() => {
    if (!firebaseUser || !isEmailVerified) {
      setTickets([]);
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'supportTickets'), where('userUid', '==', firebaseUser.uid)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SupportTicketDoc, 'id'>),
        }));
        const toMs = (t: unknown) =>
          t && typeof t === 'object' && 'toMillis' in t && typeof (t as { toMillis: () => number }).toMillis === 'function'
            ? (t as { toMillis: () => number }).toMillis()
            : 0;
        list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setTickets(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'supportTickets')
    );
    return () => unsub();
  }, [firebaseUser?.uid, isEmailVerified]);

  const watchHistoryItems = useMemo(
    () => library.filter((item) => item.progress > 0 || (item.lastPositionSec || 0) > 0),
    [library]
  );
  const watchlistItems = useMemo(
    () =>
      library.filter((item) =>
        ['WATCHING', 'PLAN_TO_WATCH', 'READING', 'PLAN_TO_READ', 'ON_HOLD', 'COMPLETED'].includes(
          item.status
        )
      ),
    [library]
  );
  const favoriteItems = useMemo(() => library.filter((item) => item.isFavorite), [library]);

  if (!isSignedIn) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">Account &amp; Profiles</h1>
        <p className="text-sm text-[#A1A1AA] max-w-md mx-auto">
          Sign in or register an ANIVORA account to manage your profile, watchlists, household Kids profiles, PIN locks, and billing.
        </p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => openAuthModal('signin')}
            className="px-5 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => openAuthModal('register')}
            className="px-5 py-2.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-sm font-medium text-[#F5F5F7]"
          >
            Create Account
          </button>
        </div>
      </div>
    );
  }

  if (firebaseUser && !isEmailVerified) {
    return (
      <div className="bg-[#101018] border border-[#E21B3C]/40 rounded-xl p-8 md:p-10 max-w-xl mx-auto text-center space-y-4">
        <MailCheck className="w-10 h-10 text-[#FF3655] mx-auto" />
        <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">Verify Your Email Address</h1>
        <p className="text-sm text-[#A1A1AA] leading-relaxed">
          Signed in as <span className="text-[#F5F5F7] font-medium">{firebaseUser.email}</span>. Verify your inbox link before creating or accessing your synced ANIVORA profile.
        </p>
        {feedback && <p className="text-xs text-emerald-400">{feedback}</p>}
        {errorMsg && <p className="text-xs text-[#FF3655]">{errorMsg}</p>}
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={async () => {
              setErrorMsg(null);
              const res = await refreshVerificationStatus();
              if (!res.verified && res.message) setErrorMsg(res.message);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            I&apos;ve Verified — Continue
          </button>
          <button
            type="button"
            onClick={async () => {
              setErrorMsg(null);
              const res = await resendVerificationEmail();
              if (res.ok) setFeedback(res.message);
              else setErrorMsg(res.message);
            }}
            className="px-4 py-2.5 rounded-lg bg-[#171720] border border-white/10 text-xs font-medium text-[#F5F5F7]"
          >
            Resend Verification Email
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="px-4 py-2.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!userPublic) {
    return (
      <div className="bg-[#101018] border border-white/10 rounded-xl p-10 text-center space-y-3 max-w-lg mx-auto">
        <RefreshCw className="w-8 h-8 text-[#E21B3C] mx-auto animate-spin" />
        <p className="text-sm text-[#A1A1AA]">Loading your ANIVORA profile...</p>
      </div>
    );
  }

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setFeedback(null);
    setUploadingAvatar(true);
    try {
      const croppedDataUrl = await processAvatarUpload(file);
      await updatePublicProfile({ avatarUrl: croppedDataUrl });
      setFeedback('Profile picture uploaded and synced.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to upload profile picture.');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    const fmtErr = validateUsernameFormat(username);
    if (fmtErr) {
      setErrorMsg(fmtErr);
      return;
    }
    if (displayName.trim().length < 2) {
      setErrorMsg('Display name must be at least 2 characters.');
      return;
    }

    setSavingProfile(true);
    try {
      await updatePublicProfile({
        username: username.trim(),
        displayName: displayName.trim(),
        bio,
      });
      setFeedback('Profile details updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);

    const pwErr = validatePasswordStrength(newPw);
    if (pwErr) {
      setErrorMsg(pwErr);
      return;
    }
    if (newPw !== confirmNewPw) {
      setErrorMsg('New passwords do not match.');
      return;
    }

    setUpdatingPw(true);
    try {
      const res = await changePassword(currPw, newPw);
      if (res.ok) {
        setFeedback(res.message);
        setCurrPw('');
        setNewPw('');
        setConfirmNewPw('');
      } else {
        setErrorMsg(res.message);
      }
    } finally {
      setUpdatingPw(false);
    }
  };

  const handleCreateSubProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    setErrorMsg(null);
    setFeedback(null);
    try {
      await createSubProfile({
        name: newProfileName,
        isKids: newProfileKids,
        pin: newProfilePin || undefined,
      });
      setNewProfileName('');
      setNewProfileKids(false);
      setNewProfilePin('');
      setFeedback('Sub-profile created.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create sub-profile.');
    }
  };

  const handleSwitch = async (profileId: string, pinProtected: boolean) => {
    if (pinProtected) {
      setPinPromptId(profileId);
      setPinInput('');
      return;
    }
    await switchSubProfile(profileId);
    setFeedback('Switched active profile.');
  };

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinPromptId) return;
    const ok = await switchSubProfile(pinPromptId, pinInput);
    if (ok) {
      setPinPromptId(null);
      setPinInput('');
      setFeedback('PIN verified. Profile switched.');
    } else {
      setErrorMsg('Incorrect PIN.');
    }
  };

  const openLibraryItem = (entry: LibraryEntryDoc, preferredMode?: 'detail' | 'watch' | 'reader') => {
    if (onOpenMedia) {
      const mode =
        preferredMode || (entry.mediaType === 'ANIME' ? 'watch' : 'reader');
      onOpenMedia(entry.mediaType, entry.mediaId, mode);
    }
  };

  const activeActivityItems =
    activityTab === 'history'
      ? watchHistoryItems
      : activityTab === 'watchlist'
      ? watchlistItems
      : favoriteItems;

  return (
    <div className="space-y-8">
      {/* Banner Header */}
      <div className="rounded-xl overflow-hidden bg-[#101018] border border-white/[0.08]">
        <div className="h-40 md:h-52 relative">
          <img
            src={userPublic.bannerUrl || ANIVORA_ASSETS.profileBannerEclipse}
            alt="Profile banner"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101018] via-[#101018]/45 to-transparent" />
        </div>
        <div className="px-6 pb-6 -mt-12 relative flex flex-wrap items-end justify-between gap-4">
          <div className="flex items-end gap-4">
            <div className="relative group shrink-0">
              <img
                src={userPublic.avatarUrl || ANIVORA_ASSETS.avatarRonin}
                alt={userPublic.displayName || userPublic.username}
                className="w-20 h-20 md:w-24 md:h-24 rounded-xl object-cover border-2 border-[#08080D] bg-[#171720]"
              />
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarFileInputRef.current?.click()}
                aria-label="Upload profile picture"
                className="absolute -bottom-1.5 -right-1.5 w-8 h-8 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] border border-[#08080D] flex items-center justify-center text-[#F5F5F7] shadow-lg transition-colors"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
              <input
                ref={avatarFileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => void handleAvatarFileChange(e)}
                className="hidden"
              />
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-[#F5F5F7]">
                  {userPublic.displayName || userPublic.username}
                </h1>
                <span className="text-xs font-mono text-[#A1A1AA]">@{userPublic.username}</span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#A1A1AA] tabular-nums">
                <span>
                  {isAdmin ? userPublic.role : 'MEMBER'} · {effectiveTier} · Level{' '}
                  {userPublic.level} ({userPublic.xp} XP)
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3 text-[#E21B3C]" />
                  {userPrivate?.email || signedInEmail || 'Owner account'}
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-[#E21B3C]" />
                  Joined{' '}
                  {formatAccountDate(
                    userPublic.createdAt,
                    firebaseUser?.metadata?.creationTime
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isOwnerUnlock && (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#171720] border border-emerald-500/30 text-[11px] font-medium text-emerald-300">
                <Shield className="w-3.5 h-3.5" />
                Owner Unlock · ULTIMATE
              </span>
            )}
            {firebaseUser && (
              <button
                type="button"
                onClick={() => void signIn(true)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-[#F5F5F7] transition-colors whitespace-nowrap"
              >
                Switch Account
              </button>
            )}
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#171720] hover:bg-[#B11226] border border-white/10 text-[#F5F5F7] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      {feedback && (
        <div className="bg-[#101018] border border-emerald-500/40 rounded-lg px-4 py-3 text-xs text-emerald-100">
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="bg-[#230910] border border-[#E21B3C]/50 rounded-lg px-4 py-3 text-xs text-[#F5F5F7]">
          {errorMsg}
        </div>
      )}

      {(isSuspended || isRestricted) && (
        <div className="bg-[#230910] border border-[#E21B3C]/50 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#FF3655] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-[#F5F5F7]">
              Account Standing: {userPublic.accountStatus}
            </p>
            <p className="text-xs text-[#A1A1AA]">
              {userPublic.moderationNote ||
                'Your account has an active moderation restriction. Posting and Watch Party hosting are paused. You may submit an appeal below.'}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Edit Profile, Upload Avatar & Presets */}
        <form
          onSubmit={handleSaveProfile}
          className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">Edit Profile</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Display Name</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={40}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Unique Username</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={24}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#A1A1AA] mb-1">Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-[#A1A1AA]">Profile Picture</p>
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => avatarFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs text-[#F5F5F7]"
              >
                <Upload className="w-3.5 h-3.5 text-[#E21B3C]" />
                {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
              </button>
            </div>
            <div className="flex items-center gap-3">
              {AVATAR_PRESETS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => void updatePublicProfile({ avatarUrl: av.url })}
                  className={`p-1 rounded-lg border ${
                    userPublic.avatarUrl === av.url ? 'border-[#E21B3C]' : 'border-white/10'
                  }`}
                >
                  <img src={av.url} alt={av.label} className="w-12 h-12 rounded object-cover" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs text-[#A1A1AA]">Banner Selection</p>
            <div className="flex flex-wrap gap-2.5">
              {BANNER_PRESETS.map((bn) => (
                <button
                  key={bn.id}
                  type="button"
                  onClick={() => void updatePublicProfile({ bannerUrl: bn.url })}
                  className={`px-3 py-1.5 text-xs rounded-lg border ${
                    userPublic.bannerUrl === bn.url
                      ? 'border-[#E21B3C] bg-[#B11226]/20 text-[#F5F5F7]'
                      : 'border-white/10 bg-[#171720] text-[#A1A1AA]'
                  }`}
                >
                  {bn.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-[#F5F5F7]"
          >
            {savingProfile ? 'Saving...' : 'Save Changes'}
          </button>
        </form>

        {/* Household Sub-Profiles (Kids & PIN) */}
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#E21B3C]" />
              <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
                Household Profiles &amp; Kids Mode
              </h2>
            </div>
            <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">
              {profiles.length} /{' '}
              {(entitlement?.limits ?? getTierDefinition(effectiveTier).limits).maxSubProfiles}
            </span>
          </div>

          <div className="space-y-2">
            {profiles.map((p) => {
              const isActive = activeProfile?.id === p.id;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-3 bg-[#171720] border border-white/[0.07] rounded-lg px-3.5 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={p.avatarUrl || ANIVORA_ASSETS.avatarRonin}
                      alt={p.name}
                      className="w-9 h-9 rounded object-cover"
                    />
                    <div>
                      <p className="text-sm font-medium text-[#F5F5F7]">{p.name}</p>
                      <p className="text-xs text-[#A1A1AA]">
                        {p.isKids ? 'Kids Safe Filter Active' : 'Standard Access'}
                        {p.pinProtected ? ' · PIN Locked' : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleSwitch(p.id, p.pinProtected)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1 ${
                      isActive
                        ? 'bg-[#B11226] text-[#F5F5F7]'
                        : 'bg-[#101018] border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
                    }`}
                  >
                    {p.pinProtected && !isActive && <Lock className="w-3 h-3" />}
                    {isActive ? 'Active' : 'Switch'}
                  </button>
                </div>
              );
            })}
          </div>

          {pinPromptId && (
            <form onSubmit={handleVerifyPin} className="bg-[#171720] border border-[#E21B3C]/50 rounded-lg p-3 flex gap-2">
              <input
                type="password"
                maxLength={8}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter Profile PIN"
                className="flex-1 bg-[#08080D] border border-white/10 rounded px-3 py-1.5 text-xs text-[#F5F5F7]"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium rounded bg-[#B11226] text-[#F5F5F7]"
              >
                Unlock
              </button>
            </form>
          )}

          <form onSubmit={handleCreateSubProfile} className="pt-3 border-t border-white/[0.06] space-y-3">
            <p className="text-xs font-medium text-[#F5F5F7]">Add New Profile</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                maxLength={30}
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Profile name"
                className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
              <input
                type="password"
                maxLength={8}
                value={newProfilePin}
                onChange={(e) => setNewProfilePin(e.target.value)}
                placeholder="Optional 4-digit PIN"
                className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={newProfileKids}
                onChange={(e) => setNewProfileKids(e.target.checked)}
                className="accent-[#E21B3C]"
              />
              Enable Kids Profile (automatically filters mature genres)
            </label>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#171720] hover:bg-[#B11226] border border-white/10 text-[#F5F5F7]"
            >
              Create Sub-Profile
            </button>
          </form>
        </section>
      </div>

      {/* Watch History, Watchlist & Favorites Hub */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Watch History, Watchlist &amp; Favorites
            </h2>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-[#08080D] p-1 rounded-lg border border-white/[0.06]">
            {(
              [
                { id: 'history', label: `Recently Watched (${watchHistoryItems.length})` },
                { id: 'watchlist', label: `Watchlist (${watchlistItems.length})` },
                { id: 'favorites', label: `Favorites (${favoriteItems.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActivityTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  activityTab === t.id
                    ? 'bg-[#B11226] text-[#F5F5F7]'
                    : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {activeActivityItems.length === 0 ? (
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-6 text-center text-xs text-[#A1A1AA]">
            {activityTab === 'history'
              ? 'No recently watched episodes or chapters recorded yet.'
              : activityTab === 'watchlist'
              ? 'Your watchlist is empty. Save anime or manga from Discover to track them here.'
              : 'No favorite titles marked yet.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeActivityItems.slice(0, 9).map((entry) => {
              const resumeClock = formatDurationSec(entry.lastPositionSec);
              return (
                <div
                  key={entry.id}
                  className="bg-[#171720] border border-white/[0.07] rounded-lg p-3 flex items-center gap-3"
                >
                  <img
                    src={entry.coverImage || ANIVORA_ASSETS.avatarRonin}
                    alt={entry.title}
                    className="w-12 h-16 rounded object-cover shrink-0 bg-[#08080D]"
                  />
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-xs font-semibold text-[#F5F5F7] truncate">{entry.title}</p>
                    <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                      {entry.mediaType === 'ANIME'
                        ? `EP ${entry.progress || 0}${entry.totalCount ? ` / ${entry.totalCount}` : ''}`
                        : `CH ${entry.progress || 0} · P${entry.lastPage || 1}`}
                      {resumeClock ? ` · ${resumeClock}` : ''}
                    </p>
                    <div className="flex items-center gap-2 pt-0.5">
                      {onOpenMedia && (
                        <button
                          type="button"
                          onClick={() => openLibraryItem(entry)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#B11226] hover:bg-[#E21B3C] text-[10px] font-medium text-[#F5F5F7]"
                        >
                          <Play className="w-2.5 h-2.5" />
                          Resume
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void upsertLibraryItem(
                            {
                              id: entry.mediaId,
                              type: entry.mediaType,
                              title: entry.title,
                              titleRomaji: entry.title,
                              coverImage: entry.coverImage || '',
                              genres: entry.genres || [],
                              description: '',
                              isAdult: false,
                            },
                            { isFavorite: !entry.isFavorite }
                          )
                        }
                        aria-label={entry.isFavorite ? 'Remove favorite' : 'Favorite title'}
                        className={`p-1 rounded border border-white/10 ${
                          entry.isFavorite ? 'text-[#E21B3C]' : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
                        }`}
                      >
                        <Heart className={`w-3 h-3 ${entry.isFavorite ? 'fill-current' : ''}`} />
                      </button>
                      <span className="text-[10px] text-[#A1A1AA] inline-flex items-center gap-1 ml-auto">
                        <Bookmark className="w-2.5 h-2.5" />
                        {entry.status.replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Account Password & Security */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Password &amp; Account Security
            </h2>
          </div>
          <span className="text-xs text-[#A1A1AA]">
            {hasPasswordProvider ? 'Email & Password Enabled' : 'Google Account Sign-In'}
          </span>
        </div>

        {isOwnerUnlock ? (
          <p className="text-xs text-[#A1A1AA] bg-[#171720] border border-emerald-500/20 rounded-lg px-4 py-3">
            Signed in with owner unlock for{' '}
            <span className="text-[#F5F5F7] font-medium">{signedInEmail}</span>. Full SUPER_ADMIN /
            ULTIMATE access is active for this session until you sign out.
          </p>
        ) : hasPasswordProvider ? (
          <form onSubmit={handleChangePassword} className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="relative">
              <input
                type={showPwFields ? 'text' : 'password'}
                required
                value={currPw}
                onChange={(e) => setCurrPw(e.target.value)}
                placeholder="Current password"
                className="w-full bg-[#171720] border border-white/10 rounded-lg pl-3 pr-9 py-2 text-xs text-[#F5F5F7]"
              />
              <button
                type="button"
                onClick={() => setShowPwFields((s) => !s)}
                aria-label={showPwFields ? 'Hide passwords' : 'Show passwords'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                {showPwFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <input
              type={showPwFields ? 'text' : 'password'}
              required
              minLength={8}
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              placeholder="New password (8+ chars, upper/lower/num)"
              className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
            />
            <div className="flex gap-2">
              <input
                type={showPwFields ? 'text' : 'password'}
                required
                minLength={8}
                value={confirmNewPw}
                onChange={(e) => setConfirmNewPw(e.target.value)}
                placeholder="Confirm new password"
                className="flex-1 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              />
              <button
                type="submit"
                disabled={updatingPw}
                className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-xs font-medium text-[#F5F5F7] whitespace-nowrap"
              >
                {updatingPw ? 'Updating...' : 'Update Password'}
              </button>
            </div>
          </form>
        ) : (
          <p className="text-xs text-[#A1A1AA] bg-[#171720] border border-white/[0.06] rounded-lg px-4 py-3">
            Your account authenticates through Google Sign-In (
            {signedInEmail || firebaseUser?.email || 'member'}). Session persistence is active across
            reloads until you click Sign Out.
          </p>
        )}
      </section>

      {/* Membership & Billing */}
      <BillingSettingsSection onFeedback={(msg) => setFeedback(msg)} />

      {/* Privacy, Data Export & Deletion */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#E21B3C]" />
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Privacy, Session &amp; Data Controls
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <label className="flex items-center justify-between bg-[#171720] border border-white/[0.06] rounded-lg px-4 py-3 cursor-pointer">
            <span className="text-[#F5F5F7]">Show library &amp; reviews publicly</span>
            <input
              type="checkbox"
              checked={userPrivate?.showActivityPublicly ?? true}
              onChange={(e) =>
                void updatePrivacySettings({ showActivityPublicly: e.target.checked })
              }
              className="accent-[#E21B3C]"
            />
          </label>
          <label className="flex items-center justify-between bg-[#171720] border border-white/[0.06] rounded-lg px-4 py-3 cursor-pointer">
            <span className="text-[#F5F5F7]">Allow Watch Party invitations</span>
            <input
              type="checkbox"
              checked={userPrivate?.allowWatchPartyInvites ?? true}
              onChange={(e) =>
                void updatePrivacySettings({ allowWatchPartyInvites: e.target.checked })
              }
              className="accent-[#E21B3C]"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/[0.06]">
          <div className="flex items-center gap-2 text-xs text-[#A1A1AA]">
            <UserCheck className="w-4 h-4 text-[#E21B3C]" />
            <span>
              Authenticated as {userPrivate?.email || signedInEmail || 'Owner account'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={exportAccountData}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#171720] border border-white/10 text-[#F5F5F7] hover:border-[#E21B3C]"
            >
              <Download className="w-3.5 h-3.5" />
              Export My Data (JSON)
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Account Data
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void deleteUserAccountData()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#E21B3C] text-[#F5F5F7]"
              >
                Confirm Permanent Deletion
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Account Support & Appeals */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Account Support &amp; Appeals
            </h2>
          </div>
          <span className="text-xs text-[#A1A1AA] tabular-nums">
            {tickets.length} {tickets.length === 1 ? 'request' : 'requests'}
          </span>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!ticketSubject.trim() || !ticketMessage.trim() || sendingTicket) return;
            setSendingTicket(true);
            try {
              await submitSupportTicket({
                category: ticketCategory,
                subject: ticketSubject,
                message: ticketMessage,
              });
              setTicketSubject('');
              setTicketMessage('');
              setFeedback('Support request submitted to the Anivora team.');
            } finally {
              setSendingTicket(false);
            }
          }}
          className="grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <select
            value={ticketCategory}
            onChange={(e) => setTicketCategory(e.target.value as SupportTicketDoc['category'])}
            className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          >
            <option value="ACCOUNT">Account Issue</option>
            <option value="APPEAL">Moderation Appeal</option>
            <option value="MEMBERSHIP">Membership Question</option>
            <option value="CONTENT">Content / Rights</option>
            <option value="TECHNICAL">Technical Bug</option>
          </select>
          <input
            type="text"
            required
            minLength={3}
            maxLength={135}
            value={ticketSubject}
            onChange={(e) => setTicketSubject(e.target.value)}
            placeholder="Subject"
            className="md:col-span-3 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          />
          <textarea
            required
            minLength={5}
            maxLength={1400}
            rows={2}
            value={ticketMessage}
            onChange={(e) => setTicketMessage(e.target.value)}
            placeholder="Describe your request or moderation appeal in detail..."
            className="md:col-span-3 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
          />
          <button
            type="submit"
            disabled={sendingTicket}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-xs font-medium text-[#F5F5F7] h-fit self-end"
          >
            <Send className="w-3.5 h-3.5" />
            {sendingTicket ? 'Submitting...' : 'Submit Ticket'}
          </button>
        </form>

        {tickets.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
            {tickets.map((t) => (
              <div
                key={t.id}
                className="bg-[#171720] border border-white/[0.06] rounded-lg p-3.5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#F5F5F7]">{t.subject}</span>
                  <span className="font-mono text-[#FF3655] tabular-nums">
                    {t.category} · {t.status}
                  </span>
                </div>
                <p className="text-xs text-[#A1A1AA]">{t.message}</p>
                {t.adminResponse && (
                  <p className="text-xs text-[#F5F5F7] bg-[#101018] border border-white/[0.06] rounded p-2.5 mt-1">
                    Admin Response: {t.adminResponse}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
