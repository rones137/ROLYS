import React, { useEffect, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { Flag, Heart, MessageCircle, Send, Trash2, UserPlus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import type { CommunityPostDoc } from '../types/anivora';

interface ReplyItem {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  body: string;
}

export function CommunityView() {
  const { firebaseUser, isEmailVerified, userPublic, isAdmin, isSuspended, isRestricted, systemSettings, openAuthModal, awardXp } = useAuth();
  const [posts, setPosts] = useState<CommunityPostDoc[]>([]);
  const [kind, setKind] = useState<'REVIEW' | 'DISCUSSION' | 'POLL'>('DISCUSSION');
  const [mediaType, setMediaType] = useState<'ANIME' | 'MANGA' | 'GENERAL'>('ANIME');
  const [mediaTitle, setMediaTitle] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [rating, setRating] = useState(9);
  const [pollOptionsText, setPollOptionsText] = useState('Action & Sakuga\nMystery & Thriller\nSlice of Life');

  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [replies, setReplies] = useState<ReplyItem[]>([]);
  const [replyText, setReplyText] = useState('');
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [pollSelections, setPollSelections] = useState<Record<string, number>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const toMs = (ts: unknown) =>
      ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function'
        ? (ts as { toMillis: () => number }).toMillis()
        : 0;

    const unsub = onSnapshot(
      query(collection(db, 'communityPosts'), where('likesCount', '>=', 0), limit(50)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<CommunityPostDoc, 'id'>),
        }));
        list.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setPosts(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'communityPosts')
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser) {
      setFollowingIds(new Set());
      return;
    }
    const unsub = onSnapshot(
      query(collection(db, 'follows'), where('followerUid', '==', firebaseUser.uid)),
      (snap) => {
        const ids = new Set<string>();
        snap.docs.forEach((d) => {
          const targetUid = d.data()?.targetUid;
          if (typeof targetUid === 'string') ids.add(targetUid);
        });
        setFollowingIds(ids);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'follows')
    );
    return () => unsub();
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (!expandedPostId) {
      setReplies([]);
      return;
    }
    const toMs = (ts: unknown) =>
      ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function'
        ? (ts as { toMillis: () => number }).toMillis()
        : 0;
    const unsub = onSnapshot(
      query(collection(db, 'communityPosts', expandedPostId, 'replies'), where('postId', '==', expandedPostId)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ReplyItem, 'id'> & { createdAt?: unknown }),
        }));
        list.sort((a, b) => toMs(a.createdAt) - toMs(b.createdAt));
        setReplies(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `communityPosts/${expandedPostId}/replies`)
    );
    return () => unsub();
  }, [expandedPostId]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userPublic) return;
    const cleanTitle = title.trim().slice(0, 135);
    const cleanBody = body.trim().slice(0, 1950);
    if (cleanTitle.length < 2 || cleanBody.length < 2) {
      setStatusMsg('Headline and body must each be at least 2 characters.');
      return;
    }
    const postId = `post-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const safeRating = Math.max(1, Math.min(10, Math.round(Number.isFinite(rating) ? rating : 8)));
    const pollOptions =
      kind === 'POLL'
        ? pollOptionsText
            .split('\n')
            .map((s) => s.trim().slice(0, 75))
            .filter(Boolean)
            .slice(0, 6)
        : undefined;

    try {
      await setDoc(doc(db, 'communityPosts', postId), {
        authorUid: firebaseUser.uid,
        authorName: userPublic.username,
        ...(userPublic.avatarUrl ? { authorAvatar: userPublic.avatarUrl } : {}),
        kind,
        mediaType,
        ...(mediaTitle.trim() ? { mediaTitle: mediaTitle.trim().slice(0, 180) } : {}),
        title: cleanTitle,
        body: cleanBody,
        ...(kind === 'REVIEW' ? { rating: safeRating } : {}),
        likesCount: 0,
        ...(pollOptions?.length ? { pollOptions } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setBody('');
      setMediaTitle('');
      setStatusMsg('Post published.');
      try {
        await awardXp(30, 'Community Contribution', 'Published a post in the ANIVORA community.');
      } catch {
        // Post succeeded even if XP notification skipped
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `communityPosts/${postId}`);
      } catch {
        setStatusMsg('Unable to publish post right now. Verify account status and try again.');
      }
    }
  };

  const handleLike = async (post: CommunityPostDoc) => {
    if (!firebaseUser || !isEmailVerified) {
      openAuthModal(firebaseUser ? 'verify' : 'signin');
      return;
    }
    const alreadyLiked = likedPostIds.has(post.id);
    const currentLikes = post.likesCount || 0;
    const nextLikes = alreadyLiked ? Math.max(0, currentLikes - 1) : currentLikes + 1;
    if (nextLikes === currentLikes) return;
    try {
      await updateDoc(doc(db, 'communityPosts', post.id), {
        likesCount: nextLikes,
        updatedAt: serverTimestamp(),
      });
      setLikedPostIds((prev) => {
        const next = new Set(prev);
        if (alreadyLiked) next.delete(post.id);
        else next.add(post.id);
        return next;
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.UPDATE, `communityPosts/${post.id}`);
      } catch {
        setStatusMsg('Unable to update reaction right now.');
      }
    }
  };

  const handleReply = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    if (!firebaseUser || !userPublic || !replyText.trim()) return;
    const replyId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'communityPosts', postId, 'replies', replyId), {
        postId,
        authorUid: firebaseUser.uid,
        authorName: userPublic.username,
        body: replyText.trim().slice(0, 950),
        createdAt: serverTimestamp(),
      });
      setReplyText('');
      try {
        await awardXp(10);
      } catch {
        // Ignore XP failure after reply succeeded
      }
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `communityPosts/${postId}/replies/${replyId}`);
      } catch {
        setStatusMsg('Unable to post reply right now.');
      }
    }
  };

  const handleFollow = async (targetUid: string) => {
    if (!firebaseUser || !isEmailVerified) {
      openAuthModal(firebaseUser ? 'verify' : 'signin');
      return;
    }
    if (targetUid === firebaseUser.uid) return;
    const followId = `${firebaseUser.uid}_${targetUid}`;
    const alreadyFollowing = followingIds.has(targetUid);
    try {
      if (alreadyFollowing) {
        await deleteDoc(doc(db, 'follows', followId));
        setStatusMsg('Unfollowed user.');
      } else {
        await setDoc(doc(db, 'follows', followId), {
          followerUid: firebaseUser.uid,
          targetUid,
          createdAt: serverTimestamp(),
        });
        setStatusMsg('Followed user.');
      }
    } catch (err) {
      try {
        handleFirestoreError(err, alreadyFollowing ? OperationType.DELETE : OperationType.CREATE, `follows/${followId}`);
      } catch {
        setStatusMsg('Unable to update follow status right now.');
      }
    }
  };

  const handleReport = async (postId: string) => {
    if (!firebaseUser || !isEmailVerified) {
      openAuthModal(firebaseUser ? 'verify' : 'signin');
      return;
    }
    const reportId = `rpt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    try {
      await setDoc(doc(db, 'reports', reportId), {
        reporterUid: firebaseUser.uid,
        targetType: 'POST',
        targetId: postId,
        reason: 'Flagged by community member for moderator review.',
        status: 'OPEN',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setStatusMsg('Report submitted for moderator review.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, `reports/${reportId}`);
      } catch {
        setStatusMsg('Unable to submit report right now.');
      }
    }
  };

  const handleDeletePost = async (postId: string) => {
    try {
      await deleteDoc(doc(db, 'communityPosts', postId));
      setStatusMsg('Post deleted.');
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.DELETE, `communityPosts/${postId}`);
      } catch {
        setStatusMsg('Unable to delete post right now.');
      }
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-white/[0.06] pb-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-[#F5F5F7]">
            Community Hub
          </h1>
          <p className="text-sm text-[#A1A1AA] mt-1">
            Reviews, episode discussions, polls, and fan activity feeds
          </p>
        </div>
        {statusMsg && (
          <p className="text-xs text-[#FF3655] bg-[#171720] px-3 py-1.5 rounded border border-white/10">
            {statusMsg}
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Composer */}
        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 h-fit space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">Create Post</h2>
          {!systemSettings.communityPostingEnabled && !isAdmin ? (
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Community posting is currently paused by platform administrators for scheduled moderation or maintenance.
            </p>
          ) : isSuspended || isRestricted ? (
            <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-lg p-3.5 space-y-1.5">
              <p className="text-xs font-semibold text-[#FF3655]">
                Posting Disabled ({userPublic?.accountStatus})
              </p>
              <p className="text-xs text-[#A1A1AA]">
                {userPublic?.moderationNote ||
                  'Your account currently has an active moderation restriction. Visit Profile > Account Support & Appeals to request a review.'}
              </p>
            </div>
          ) : firebaseUser && isEmailVerified ? (
            <form onSubmit={handleCreatePost} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as 'REVIEW' | 'DISCUSSION' | 'POLL')}
                  className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                >
                  <option value="DISCUSSION">Discussion</option>
                  <option value="REVIEW">Review</option>
                  <option value="POLL">Poll</option>
                </select>
                <select
                  value={mediaType}
                  onChange={(e) => setMediaType(e.target.value as 'ANIME' | 'MANGA' | 'GENERAL')}
                  className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                >
                  <option value="ANIME">Anime</option>
                  <option value="MANGA">Manga</option>
                  <option value="GENERAL">General</option>
                </select>
              </div>

              <input
                type="text"
                value={mediaTitle}
                onChange={(e) => setMediaTitle(e.target.value)}
                placeholder="Series title (optional)"
                maxLength={180}
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
              />

              <input
                type="text"
                required
                minLength={2}
                maxLength={135}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Headline"
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
              />

              {kind === 'REVIEW' && (
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Score (1-10)</label>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm font-mono text-[#F5F5F7]"
                  />
                </div>
              )}

              <textarea
                required
                minLength={2}
                maxLength={1950}
                rows={4}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Share your thoughts cleanly (no spoilers in titles)..."
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7]"
              />

              {kind === 'POLL' && (
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">
                    Poll options (one per line)
                  </label>
                  <textarea
                    rows={3}
                    value={pollOptionsText}
                    onChange={(e) => setPollOptionsText(e.target.value)}
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                  />
                </div>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7] transition-colors"
              >
                Publish Post
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-[#A1A1AA]">
                {firebaseUser
                  ? 'Verify your email address to publish reviews, reply to threads, follow fans, or report violations.'
                  : 'Sign in or create an account to publish reviews, reply to threads, follow fans, or report violations.'}
              </p>
              <button
                type="button"
                onClick={() => openAuthModal(firebaseUser ? 'verify' : 'signin')}
                className="w-full py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-sm font-medium text-[#F5F5F7]"
              >
                {firebaseUser ? 'Verify Email to Post' : 'Sign In / Create Account'}
              </button>
            </div>
          )}
        </div>

        {/* Feed */}
        <div className="lg:col-span-2 space-y-4">
          {posts.length === 0 ? (
            <div className="bg-[#101018] border border-white/[0.06] rounded-xl p-8 text-center text-sm text-[#A1A1AA]">
              No community posts yet. Start the conversation!
            </div>
          ) : (
            posts.map((post) => (
              <article
                key={post.id}
                className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#A1A1AA]">
                      {post.kind} · {post.mediaType}
                      {post.mediaTitle ? ` · ${post.mediaTitle}` : ''}
                      {post.rating ? ` · ${post.rating}/10` : ''}
                    </p>
                    <h3 className="font-display text-lg font-semibold text-[#F5F5F7] mt-0.5">
                      {post.title}
                    </h3>
                    <p className="text-xs text-[#A1A1AA] mt-0.5">By {post.authorName}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {firebaseUser && post.authorUid !== firebaseUser.uid && (
                      <button
                        type="button"
                        onClick={() => void handleFollow(post.authorUid)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        {followingIds.has(post.authorUid) ? 'Following' : 'Follow'}
                      </button>
                    )}
                    {firebaseUser && (
                      <button
                        type="button"
                        onClick={() => void handleReport(post.id)}
                        aria-label="Report post"
                        className="p-1.5 text-[#A1A1AA] hover:text-[#FF3655]"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {(firebaseUser?.uid === post.authorUid || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post.id)}
                        aria-label="Delete post"
                        className="p-1.5 text-[#A1A1AA] hover:text-[#FF3655]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm text-[#F5F5F7]/90 leading-relaxed whitespace-pre-line">
                  {post.body}
                </p>

                {post.pollOptions && post.pollOptions.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {post.pollOptions.map((opt, idx) => {
                      const picked = pollSelections[post.id] === idx;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setPollSelections((prev) => ({ ...prev, [post.id]: idx }));
                            setStatusMsg(`Selected "${opt}" in this session.`);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs rounded border transition-colors ${
                            picked
                              ? 'bg-[#B11226]/25 border-[#E21B3C]/60 text-[#F5F5F7]'
                              : 'bg-[#171720] border-white/[0.06] text-[#F5F5F7] hover:border-white/20'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center gap-4 pt-2 border-t border-white/[0.06] text-xs">
                  <button
                    type="button"
                    onClick={() => void handleLike(post)}
                    className={`inline-flex items-center gap-1.5 tabular-nums transition-colors ${
                      likedPostIds.has(post.id)
                        ? 'text-[#FF3655]'
                        : 'text-[#A1A1AA] hover:text-[#FF3655]'
                    }`}
                  >
                    <Heart className={`w-3.5 h-3.5 ${likedPostIds.has(post.id) ? 'fill-current' : ''}`} />
                    {post.likesCount || 0} Reactions
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedPostId((id) => (id === post.id ? null : post.id))
                    }
                    className="inline-flex items-center gap-1.5 text-[#A1A1AA] hover:text-[#F5F5F7]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Replies
                  </button>
                </div>

                {expandedPostId === post.id && (
                  <div className="pt-3 border-t border-white/[0.06] space-y-3">
                    {replies.map((rep) => (
                      <div key={rep.id} className="bg-[#171720] rounded-lg p-3 space-y-1">
                        <p className="text-xs font-medium text-[#FF3655]">{rep.authorName}</p>
                        <p className="text-xs text-[#F5F5F7]">{rep.body}</p>
                      </div>
                    ))}

                    {firebaseUser && (
                      <form onSubmit={(e) => void handleReply(e, post.id)} className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Write a reply..."
                          className="flex-1 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                        />
                        <button
                          type="submit"
                          className="px-3 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Reply
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
