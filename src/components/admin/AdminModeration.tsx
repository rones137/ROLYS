import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  MessageSquare,
  Search,
  ShieldAlert,
  Trash2,
  UserX,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import type { CommunityPostDoc } from '../../types/anivora';
import type { AdminContextShared, ReportItem } from './adminTypes';
import { formatTs } from './adminTypes';

interface ReplyRecord {
  id: string;
  postId: string;
  authorUid: string;
  authorName: string;
  body: string;
  createdAt?: unknown;
}

export function AdminModeration({ shared }: { shared: AdminContextShared }) {
  const { firebaseUser, isPrimaryAdmin } = useAuth();
  const {
    reports,
    posts,
    moderationActions,
    userByUid,
    recordAudit,
    notifySuccess,
    notifyError,
  } = shared;

  const [subTab, setSubTab] = useState<'reports' | 'discussions' | 'history'>('reports');
  const [reportFilter, setReportFilter] = useState<'ALL' | 'OPEN' | 'REVIEWED' | 'DISMISSED'>('OPEN');
  const [reportTypeFilter, setReportTypeFilter] = useState<'ALL' | 'USER' | 'POST' | 'REPLY' | 'PARTY'>('ALL');
  const [postSearch, setPostSearch] = useState('');

  const [expandedPostId, setExpandedPostId] = useState<string | null>(null);
  const [postReplies, setPostReplies] = useState<ReplyRecord[]>([]);

  const [modModal, setModModal] = useState<{
    title: string;
    targetType: 'USER' | 'POST' | 'REPLY' | 'PARTY';
    targetId: string;
    parentPostId?: string;
    targetUid?: string;
    actionType: 'WARNING' | 'RESTRICTION' | 'SUSPENSION' | 'CONTENT_REMOVAL';
    relatedReportId?: string;
  } | null>(null);
  const [modReason, setModReason] = useState('');
  const [modEvidence, setModEvidence] = useState('');
  const [executingMod, setExecutingMod] = useState(false);
  const [resolvingReportId, setResolvingReportId] = useState<string | null>(null);

  useEffect(() => {
    if (!expandedPostId) {
      setPostReplies([]);
      return;
    }
    let active = true;
    const unsub = onSnapshot(
      query(
        collection(db, 'communityPosts', expandedPostId, 'replies'),
        where('postId', '==', expandedPostId)
      ),
      (snap) => {
        if (!active) return;
        setPostReplies(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReplyRecord, 'id'>),
          }))
        );
      },
      (err) => {
        if (active) {
          handleFirestoreError(err, OperationType.LIST, `communityPosts/${expandedPostId}/replies`);
        }
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [expandedPostId]);

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (reportFilter !== 'ALL' && r.status !== reportFilter) return false;
      if (reportTypeFilter !== 'ALL' && r.targetType !== reportTypeFilter) return false;
      return true;
    });
  }, [reports, reportFilter, reportTypeFilter]);

  const filteredPosts = useMemo(() => {
    if (!postSearch.trim()) return posts;
    const q = postSearch.trim().toLowerCase();
    return posts.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q)
    );
  }, [posts, postSearch]);

  const handleResolveReport = async (rep: ReportItem, status: 'REVIEWED' | 'DISMISSED') => {
    if (!firebaseUser || resolvingReportId) return;
    setResolvingReportId(rep.id);
    try {
      await updateDoc(doc(db, 'reports', rep.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      if (status === 'DISMISSED') {
        const actId = `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'moderationActions', actId), {
          actorUid: firebaseUser.uid,
          targetType: rep.targetType,
          targetId: rep.targetId,
          actionType: 'REPORT_DISMISSED',
          reason: `Dismissed report ${rep.id}`,
          createdAt: serverTimestamp(),
        });
      }
      await recordAudit(`REPORT_${status}`, `reports/${rep.id}`);
      notifySuccess(`Report marked ${status}.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to resolve report.');
      handleFirestoreError(err, OperationType.UPDATE, `reports/${rep.id}`);
    } finally {
      setResolvingReportId(null);
    }
  };

  const handleExecuteModerationAction = async () => {
    if (!modModal || !firebaseUser || executingMod) return;
    const cleanReason = modReason.trim();
    if (cleanReason.length < 3) {
      notifyError('Reason is required (minimum 3 characters).');
      return;
    }

    setExecutingMod(true);
    try {
      if (modModal.actionType === 'CONTENT_REMOVAL') {
        if (modModal.targetType === 'POST') {
          await deleteDoc(doc(db, 'communityPosts', modModal.targetId));
          if (expandedPostId === modModal.targetId) {
            setExpandedPostId(null);
          }
        } else if (modModal.targetType === 'PARTY') {
          await deleteDoc(doc(db, 'watchParties', modModal.targetId));
        } else if (modModal.targetType === 'REPLY') {
          const parentId = modModal.parentPostId || expandedPostId;
          if (!parentId) {
            throw new Error('Missing parent discussion reference for reply deletion.');
          }
          await deleteDoc(doc(db, 'communityPosts', parentId, 'replies', modModal.targetId));
        }
      }

      if (
        modModal.targetUid &&
        (modModal.actionType === 'RESTRICTION' || modModal.actionType === 'SUSPENSION')
      ) {
        await updateDoc(doc(db, 'users', modModal.targetUid), {
          accountStatus: modModal.actionType === 'SUSPENSION' ? 'SUSPENDED' : 'RESTRICTED',
          moderationNote: cleanReason.slice(0, 235),
          updatedAt: serverTimestamp(),
        });
      }

      if (modModal.targetUid) {
        const notifId = `modn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        await setDoc(doc(db, 'users', modModal.targetUid, 'notifications', notifId), {
          uid: modModal.targetUid,
          title: `Moderation Notice: ${modModal.actionType.replace('_', ' ')}`,
          body: cleanReason.slice(0, 270),
          kind: 'SYSTEM',
          read: false,
          createdAt: serverTimestamp(),
        });
      }

      if (modModal.relatedReportId) {
        await updateDoc(doc(db, 'reports', modModal.relatedReportId), {
          status: 'REVIEWED',
          updatedAt: serverTimestamp(),
        });
      }

      const actId = `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'moderationActions', actId), {
        actorUid: firebaseUser.uid,
        targetType: modModal.targetType,
        targetId: modModal.targetId,
        ...(modModal.targetUid ? { targetUid: modModal.targetUid } : {}),
        actionType: modModal.actionType,
        reason: cleanReason.slice(0, 490),
        ...(modEvidence.trim() ? { evidence: modEvidence.trim().slice(0, 490) } : {}),
        createdAt: serverTimestamp(),
      });

      await recordAudit(
        `MOD_${modModal.actionType}`,
        `${modModal.targetType.toLowerCase()}/${modModal.targetId}`
      );
      notifySuccess(`Recorded ${modModal.actionType} action with audit trail.`);
      setModModal(null);
      setModReason('');
      setModEvidence('');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to execute moderation action.');
      handleFirestoreError(err, OperationType.WRITE, `moderationActions`);
    } finally {
      setExecutingMod(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('reports')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border whitespace-nowrap ${
              subTab === 'reports'
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            Reported Queue ({reports.filter((r) => r.status === 'OPEN').length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('discussions')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border whitespace-nowrap ${
              subTab === 'discussions'
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            Discussions & Replies ({posts.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border whitespace-nowrap ${
              subTab === 'history'
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Moderation History ({moderationActions.length})
          </button>
        </div>
      </div>

      {/* Reports Queue */}
      {subTab === 'reports' && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['OPEN', 'REVIEWED', 'DISMISSED', 'ALL'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReportFilter(st)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border whitespace-nowrap ${
                    reportFilter === st
                      ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                      : 'bg-[#171720] border-white/10 text-[#A1A1AA]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <select
              value={reportTypeFilter}
              onChange={(e) => setReportTypeFilter(e.target.value as typeof reportTypeFilter)}
              className="bg-[#171720] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-[#F5F5F7]"
            >
              <option value="ALL">All Report Types</option>
              <option value="USER">Reported Users</option>
              <option value="POST">Reported Posts</option>
              <option value="REPLY">Reported Comments / Replies</option>
              <option value="PARTY">Reported Watch Parties</option>
            </select>
          </div>

          {!isPrimaryAdmin ? (
            <p className="text-xs text-[#A1A1AA]">
              Cross-user report listing requires the Primary Super Admin account under current Firestore list security rules.
            </p>
          ) : filteredReports.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">
              No moderation reports match your current filter.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredReports.map((rep) => (
                <div
                  key={rep.id}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs tabular-nums">
                    <span className="font-mono text-[#FF3655]">
                      {rep.targetType} · {rep.status}
                    </span>
                    <span className="text-[#A1A1AA]">{formatTs(rep.createdAt)}</span>
                  </div>
                  <p className="text-xs text-[#F5F5F7]">{rep.reason}</p>
                  <p className="text-[11px] text-[#A1A1AA] font-mono">
                    Target: {rep.targetId} · Reporter:{' '}
                    {userByUid.get(rep.reporterUid)?.username || rep.reporterUid}
                  </p>
                  {rep.status === 'OPEN' && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        disabled={resolvingReportId === rep.id}
                        onClick={() => void handleResolveReport(rep, 'REVIEWED')}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded bg-[#B11226] hover:bg-[#E21B3C] text-[#F5F5F7] disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Mark Reviewed
                      </button>
                      {(rep.targetType === 'POST' || rep.targetType === 'PARTY') && (
                        <button
                          type="button"
                          onClick={() =>
                            setModModal({
                              title: `Remove Reported ${rep.targetType}`,
                              targetType: rep.targetType,
                              targetId: rep.targetId,
                              actionType: 'CONTENT_REMOVAL',
                              relatedReportId: rep.id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove Content
                        </button>
                      )}
                      {rep.targetType === 'USER' && (
                        <button
                          type="button"
                          onClick={() =>
                            setModModal({
                              title: `Suspend Reported User`,
                              targetType: 'USER',
                              targetId: rep.targetId,
                              targetUid: rep.targetId,
                              actionType: 'SUSPENSION',
                              relatedReportId: rep.id,
                            })
                          }
                          className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655]"
                        >
                          <UserX className="w-3 h-3" />
                          Suspend User
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={resolvingReportId === rep.id}
                        onClick={() => void handleResolveReport(rep, 'DISMISSED')}
                        className="px-3 py-1 text-xs rounded bg-[#101018] border border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7] disabled:opacity-40"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Discussions & Replies Management */}
      {subTab === 'discussions' && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Discussions, Reviews & Comment Threads
            </h2>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={postSearch}
                onChange={(e) => setPostSearch(e.target.value)}
                placeholder="Search title, author, body..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#171720] border border-white/10 rounded-lg text-[#F5F5F7]"
              />
            </div>
          </div>

          {filteredPosts.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">No discussions match your search.</p>
          ) : (
            <div className="space-y-3">
              {filteredPosts.map((post: CommunityPostDoc) => {
                const isExpanded = expandedPostId === post.id;
                return (
                  <div
                    key={post.id}
                    className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                          {post.kind} · {post.authorName} · {post.likesCount} likes
                        </p>
                        <h3 className="text-sm font-semibold text-[#F5F5F7]">{post.title}</h3>
                        <p className="text-xs text-[#A1A1AA] line-clamp-2">{post.body}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedPostId(isExpanded ? null : post.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-xs text-[#F5F5F7]"
                        >
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                          Replies
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModModal({
                              title: `Warn Author (${post.authorName})`,
                              targetType: 'USER',
                              targetId: post.authorUid,
                              targetUid: post.authorUid,
                              actionType: 'WARNING',
                            })
                          }
                          className="px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-xs text-amber-300"
                        >
                          Warn
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModModal({
                              title: `Restrict Author (${post.authorName})`,
                              targetType: 'USER',
                              targetId: post.authorUid,
                              targetUid: post.authorUid,
                              actionType: 'RESTRICTION',
                            })
                          }
                          className="px-2.5 py-1 rounded bg-[#101018] border border-amber-500/30 text-xs text-amber-300"
                        >
                          Restrict
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setModModal({
                              title: `Remove Post "${post.title}"`,
                              targetType: 'POST',
                              targetId: post.id,
                              targetUid: post.authorUid,
                              actionType: 'CONTENT_REMOVAL',
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#230910] border border-[#E21B3C]/40 text-xs text-[#FF3655]"
                        >
                          <Trash2 className="w-3 h-3" />
                          Remove
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2 border-t border-white/[0.06] space-y-2">
                        {postReplies.length === 0 ? (
                          <p className="text-[11px] text-[#A1A1AA]">No replies under this thread.</p>
                        ) : (
                          postReplies.map((rep) => (
                            <div
                              key={rep.id}
                              className="bg-[#101018] rounded-lg px-3 py-2 flex items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-[#FF3655]">{rep.authorName}</p>
                                <p className="text-[#F5F5F7] break-words">{rep.body}</p>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  setModModal({
                                    title: `Remove Comment by ${rep.authorName}`,
                                    targetType: 'REPLY',
                                    targetId: rep.id,
                                    parentPostId: post.id,
                                    targetUid: rep.authorUid,
                                    actionType: 'CONTENT_REMOVAL',
                                  })
                                }
                                className="p-1.5 rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655] shrink-0"
                                aria-label="Remove comment"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Moderation History */}
      {subTab === 'history' && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Moderation Actions History
          </h2>

          {!isPrimaryAdmin ? (
            <p className="text-xs text-[#A1A1AA]">
              Full moderation history is restricted to the Primary Super Admin account.
            </p>
          ) : moderationActions.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">
              No moderation actions recorded yet.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/10 text-[#A1A1AA]">
                    <th className="py-2.5 pr-4">Action</th>
                    <th className="py-2.5 pr-4">Target</th>
                    <th className="py-2.5 pr-4">Reason & Evidence</th>
                    <th className="py-2.5 pr-4">Moderator</th>
                    <th className="py-2.5 text-right">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {moderationActions.map((act) => (
                    <tr key={act.id} className="hover:bg-[#171720]/40">
                      <td className="py-2.5 pr-4 font-mono text-[#FF3655]">{act.actionType}</td>
                      <td className="py-2.5 pr-4 font-mono text-[#F5F5F7]">
                        {act.targetType} · {act.targetId}
                      </td>
                      <td className="py-2.5 pr-4 text-[#A1A1AA]">
                        <p className="text-[#F5F5F7]">{act.reason}</p>
                        {act.evidence && <p className="text-[11px] font-mono">Evidence: {act.evidence}</p>}
                      </td>
                      <td className="py-2.5 pr-4 text-[#A1A1AA]">
                        {userByUid.get(act.actorUid)?.username || act.actorUid}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-[#A1A1AA]">
                        {formatTs(act.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Moderation Reason & Evidence Modal */}
      {modModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-md bg-[#101018] border border-white/15 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              {modModal.title}
            </h3>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[#A1A1AA] mb-1">Reason (logged in Audit & History) *</label>
                <textarea
                  rows={3}
                  value={modReason}
                  onChange={(e) => setModReason(e.target.value)}
                  placeholder="Specify guideline violation or moderation justification..."
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                />
              </div>
              <div>
                <label className="block text-[#A1A1AA] mb-1">Evidence Reference (optional)</label>
                <input
                  type="text"
                  value={modEvidence}
                  onChange={(e) => setModEvidence(e.target.value)}
                  placeholder="Report ID, quote, or policy clause..."
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={executingMod}
                onClick={() => {
                  setModModal(null);
                  setModReason('');
                  setModEvidence('');
                }}
                className="px-3.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#A1A1AA] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={executingMod}
                onClick={() => void handleExecuteModerationAction()}
                className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
              >
                {executingMod ? 'Executing...' : 'Execute Action'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
