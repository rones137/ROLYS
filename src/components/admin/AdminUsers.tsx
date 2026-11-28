import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  LifeBuoy,
  Search,
  Shield,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import { ANIVORA_ASSETS } from '../../constants/assets';
import { normalizePlanTier } from '../../shared/entitlements';
import type {
  AccountStatus,
  SupportTicketDoc,
  UserPublicDoc,
  UserRole,
} from '../../types/anivora';
import type { AdminContextShared } from './adminTypes';
import { ConfirmDialog, formatTs } from './adminTypes';

const PAGE_SIZE = 10;

export function AdminUsers({ shared }: { shared: AdminContextShared }) {
  const { firebaseUser, userPublic, isPrimaryAdmin } = useAuth();
  const {
    users,
    posts,
    parties,
    reports,
    supportTickets,
    recordAudit,
    notifySuccess,
    notifyError,
  } = shared;

  const canManageRoles =
    isPrimaryAdmin || userPublic?.role === 'ADMIN' || userPublic?.role === 'SUPER_ADMIN';

  const [subTab, setSubTab] = useState<'directory' | 'tickets'>('directory');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [planFilter, setPlanFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [page, setPage] = useState(1);

  const [selectedUserUid, setSelectedUserUid] = useState<string | null>(null);
  const selectedUser = useMemo(
    () => (selectedUserUid ? users.find((u) => u.uid === selectedUserUid) || null : null),
    [users, selectedUserUid]
  );

  const [actionModal, setActionModal] = useState<{
    user: UserPublicDoc;
    nextStatus: AccountStatus;
    actionType: 'WARNING' | 'RESTRICTION' | 'SUSPENSION' | 'RESTORE';
  } | null>(null);
  const [reason, setReason] = useState('');
  const [evidence, setEvidence] = useState('');
  const [submittingStanding, setSubmittingStanding] = useState(false);

  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: UserPublicDoc;
    nextRole: UserRole;
  } | null>(null);

  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'OPEN' | 'IN_PROGRESS' | 'RESOLVED'>('OPEN');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busyTicketId, setBusyTicketId] = useState<string | null>(null);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (planFilter !== 'ALL' && normalizePlanTier(u.planTier) !== planFilter) return false;
      const standing = u.accountStatus || 'ACTIVE';
      if (statusFilter !== 'ALL' && standing !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          u.username.toLowerCase().includes(q) ||
          (u.displayName || '').toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q) ||
          u.role.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, roleFilter, planFilter, statusFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const filteredTickets = useMemo(() => {
    return supportTickets.filter((t) =>
      ticketFilter === 'ALL' ? true : t.status === ticketFilter
    );
  }, [supportTickets, ticketFilter]);

  const applyRoleChange = async (targetUser: UserPublicDoc, nextRole: UserRole) => {
    if (!firebaseUser) return;
    if (!canManageRoles) {
      notifyError('Only ADMIN or SUPER_ADMIN roles can modify account roles.');
      return;
    }
    if (targetUser.uid === firebaseUser.uid && isPrimaryAdmin && nextRole !== 'SUPER_ADMIN') {
      notifyError('Primary Super Admin cannot demote their own root role.');
      return;
    }
    try {
      await updateDoc(doc(db, 'users', targetUser.uid), {
        role: nextRole,
        updatedAt: serverTimestamp(),
      });
      await recordAudit(`USER_ROLE_${nextRole}`, `users/${targetUser.uid} (${targetUser.username})`);
      notifySuccess(`Updated ${targetUser.username}'s role to ${nextRole}.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : `Unable to update ${targetUser.username}'s role.`);
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    }
  };

  const applyStandingAction = async () => {
    if (!actionModal || !firebaseUser || submittingStanding) return;
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) {
      notifyError('Please provide a clear moderation reason (minimum 3 characters).');
      return;
    }
    const { user: targetUser, nextStatus, actionType } = actionModal;
    setSubmittingStanding(true);
    try {
      if (actionType !== 'WARNING') {
        await updateDoc(doc(db, 'users', targetUser.uid), {
          accountStatus: nextStatus,
          moderationNote: actionType === 'RESTORE' ? '' : cleanReason.slice(0, 235),
          updatedAt: serverTimestamp(),
        });
      }

      const actId = `mod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'moderationActions', actId), {
        actorUid: firebaseUser.uid,
        targetType: 'USER',
        targetId: targetUser.uid,
        targetUid: targetUser.uid,
        actionType,
        reason: cleanReason.slice(0, 490),
        ...(evidence.trim() ? { evidence: evidence.trim().slice(0, 490) } : {}),
        createdAt: serverTimestamp(),
      });

      const notifId = `modn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'users', targetUser.uid, 'notifications', notifId), {
        uid: targetUser.uid,
        title:
          actionType === 'RESTORE'
            ? 'Account Standing Restored'
            : actionType === 'WARNING'
            ? 'Account Moderation Warning'
            : `Account ${nextStatus}`,
        body: cleanReason.slice(0, 270),
        kind: 'SYSTEM',
        read: false,
        createdAt: serverTimestamp(),
      });

      await recordAudit(`USER_${actionType}`, `users/${targetUser.uid} (${targetUser.username})`);
      notifySuccess(`${actionType} applied to ${targetUser.username}.`);
      setActionModal(null);
      setReason('');
      setEvidence('');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : `Unable to apply ${actionType}.`);
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUser.uid}`);
    } finally {
      setSubmittingStanding(false);
    }
  };

  const handleUpdateTicket = async (
    ticket: SupportTicketDoc,
    nextStatus: SupportTicketDoc['status']
  ) => {
    if (busyTicketId) return;
    const responseText = (replyDrafts[ticket.id] ?? ticket.adminResponse ?? '').trim();
    setBusyTicketId(ticket.id);
    try {
      await updateDoc(doc(db, 'supportTickets', ticket.id), {
        status: nextStatus,
        ...(responseText ? { adminResponse: responseText.slice(0, 990) } : {}),
        updatedAt: serverTimestamp(),
      });
      await recordAudit(`SUPPORT_TICKET_${nextStatus}`, `supportTickets/${ticket.id}`);
      notifySuccess(`Support ticket marked ${nextStatus}.`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to update support ticket.');
      handleFirestoreError(err, OperationType.UPDATE, `supportTickets/${ticket.id}`);
    } finally {
      setBusyTicketId(null);
    }
  };

  const inspectedPosts = selectedUser
    ? posts.filter((p) => p.authorUid === selectedUser.uid)
    : [];
  const inspectedParties = selectedUser
    ? parties.filter((p) => p.hostUid === selectedUser.uid)
    : [];
  const inspectedReports = selectedUser
    ? reports.filter(
        (r) =>
          (r.targetType === 'USER' && r.targetId === selectedUser.uid) ||
          r.reporterUid === selectedUser.uid
      )
    : [];

  return (
    <div className="space-y-6">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('directory')}
            className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              subTab === 'directory'
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            Member Directory ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tickets')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              subTab === 'tickets'
                ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                : 'bg-[#101018] border-white/10 text-[#A1A1AA] hover:text-[#F5F5F7]'
            }`}
          >
            <LifeBuoy className="w-3.5 h-3.5" />
            Support & Appeals ({supportTickets.filter((t) => t.status !== 'RESOLVED').length})
          </button>
        </div>

        <p className="text-xs text-[#A1A1AA] tabular-nums">
          {users.filter((u) => (u.accountStatus || 'ACTIVE') === 'ACTIVE').length} active ·{' '}
          {users.filter((u) => u.accountStatus === 'RESTRICTED').length} restricted ·{' '}
          {users.filter((u) => u.accountStatus === 'SUSPENDED').length} suspended
        </p>
      </div>

      {subTab === 'directory' && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search username, UID, or role..."
                className="w-full pl-8 pr-3 py-2 text-xs bg-[#171720] border border-white/10 rounded-lg text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              >
                <option value="ALL">All Roles</option>
                <option value="USER">USER</option>
                <option value="MODERATOR">MODERATOR</option>
                <option value="ADMIN">ADMIN</option>
                <option value="SUPER_ADMIN">SUPER_ADMIN</option>
              </select>

              <select
                value={planFilter}
                onChange={(e) => {
                  setPlanFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              >
                <option value="ALL">All Plans</option>
                <option value="FREE">FREE</option>
                <option value="BASIC">BASIC</option>
                <option value="PREMIUM">PREMIUM</option>
                <option value="ULTIMATE">ULTIMATE</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
              >
                <option value="ALL">All Standings</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="RESTRICTED">RESTRICTED</option>
                <option value="SUSPENDED">SUSPENDED</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2.5 pr-4">User</th>
                  <th className="py-2.5 pr-4">Standing</th>
                  <th className="py-2.5 pr-4">Role</th>
                  <th className="py-2.5 pr-4">Membership</th>
                  <th className="py-2.5 pr-4">Joined</th>
                  <th className="py-2.5 pr-4 text-right">Level / XP</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {pagedUsers.map((u) => {
                  const standing = u.accountStatus || 'ACTIVE';
                  return (
                    <tr key={u.uid} className="hover:bg-[#171720]/40">
                      <td className="py-2.5 pr-4">
                        <div className="flex items-center gap-2.5">
                          <img
                            src={u.avatarUrl || ANIVORA_ASSETS.avatarRonin}
                            alt={u.username}
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 rounded object-cover bg-[#171720]"
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#F5F5F7] truncate">
                              {u.displayName || u.username}
                              {u.uid === firebaseUser?.uid ? ' (You)' : ''}
                            </p>
                            <p className="font-mono text-[10px] text-[#A1A1AA] truncate max-w-[160px]">
                              @{u.username} · {u.uid}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 font-mono">
                        <span
                          className={
                            standing === 'ACTIVE'
                              ? 'text-emerald-400'
                              : standing === 'RESTRICTED'
                              ? 'text-amber-400'
                              : 'text-[#FF3655]'
                          }
                        >
                          {standing}
                        </span>
                      </td>
                      <td className="py-2.5 pr-4">
                        <select
                          aria-label={`Role for ${u.username}`}
                          value={u.role}
                          disabled={!canManageRoles}
                          onChange={(e) =>
                            setPendingRoleChange({
                              user: u,
                              nextRole: e.target.value as UserRole,
                            })
                          }
                          className="bg-[#171720] border border-white/10 rounded px-2 py-1 text-xs text-[#F5F5F7] disabled:opacity-60"
                        >
                          <option value="USER">USER</option>
                          <option value="MODERATOR">MODERATOR</option>
                          <option value="ADMIN">ADMIN</option>
                          <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        </select>
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[#A1A1AA]">{normalizePlanTier(u.planTier)}</td>
                      <td className="py-2.5 pr-4 text-[#A1A1AA] whitespace-nowrap">{formatTs(u.createdAt)}</td>
                      <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#A1A1AA]">
                        Lv {u.level} · {u.xp} XP
                      </td>
                      <td className="py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedUserUid(u.uid)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-[#F5F5F7] whitespace-nowrap"
                          >
                            <Eye className="w-3 h-3" />
                            Inspect
                          </button>
                          {standing !== 'SUSPENDED' ? (
                            <button
                              type="button"
                              disabled={u.uid === firebaseUser?.uid}
                              onClick={() =>
                                setActionModal({
                                  user: u,
                                  nextStatus: 'SUSPENDED',
                                  actionType: 'SUSPENSION',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655] disabled:opacity-40 whitespace-nowrap"
                            >
                              <UserX className="w-3 h-3" />
                              Suspend
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setActionModal({
                                  user: u,
                                  nextStatus: 'ACTIVE',
                                  actionType: 'RESTORE',
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#171720] border border-emerald-500/40 text-emerald-400 whitespace-nowrap"
                            >
                              <UserCheck className="w-3 h-3" />
                              Restore
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {pagedUsers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-[#A1A1AA]">
                      No members match your current filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 border-t border-white/[0.06] text-xs text-[#A1A1AA]">
              <span className="tabular-nums">
                Page {currentPage} of {totalPages} ({filteredUsers.length} members)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1 rounded bg-[#171720] border border-white/10 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-1 rounded bg-[#171720] border border-white/10 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {subTab === 'tickets' && (
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
                Account Support & Moderation Appeals
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Review user-submitted tickets, post official responses, and track resolutions.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'ALL'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTicketFilter(st)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium border whitespace-nowrap ${
                    ticketFilter === st
                      ? 'bg-[#B11226] border-[#E21B3C] text-[#F5F5F7]'
                      : 'bg-[#171720] border-white/10 text-[#A1A1AA]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {!isPrimaryAdmin ? (
            <p className="text-xs text-[#A1A1AA]">
              Cross-user support ticket listing is restricted to the Primary Super Admin by Firestore list security rules.
            </p>
          ) : filteredTickets.length === 0 ? (
            <p className="text-xs text-[#A1A1AA] py-6 text-center">
              No support requests in this queue.
            </p>
          ) : (
            <div className="space-y-3">
              {filteredTickets.map((t) => (
                <div
                  key={t.id}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono text-[#FF3655]">{t.category} · {t.status}</span>
                      <h3 className="font-semibold text-[#F5F5F7] text-sm mt-0.5">{t.subject}</h3>
                      <p className="text-[11px] text-[#A1A1AA]">
                        From {t.username} ({t.userUid}) · {formatTs(t.createdAt)}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#F5F5F7]/90 leading-relaxed">{t.message}</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={replyDrafts[t.id] ?? t.adminResponse ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="Write official response to user..."
                      className="flex-1 bg-[#101018] border border-white/10 rounded-lg px-3 py-1.5 text-xs text-[#F5F5F7]"
                    />
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busyTicketId === t.id}
                        onClick={() => void handleUpdateTicket(t, 'IN_PROGRESS')}
                        className="px-3 py-1.5 rounded bg-[#101018] border border-white/10 text-xs text-[#F5F5F7] hover:border-[#E21B3C] disabled:opacity-40"
                      >
                        In Progress
                      </button>
                      <button
                        type="button"
                        disabled={busyTicketId === t.id}
                        onClick={() => void handleUpdateTicket(t, 'RESOLVED')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-40"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolve
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* User Inspection Drawer / Modal */}
      {selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-end bg-black/70">
          <div className="w-full max-w-lg h-full bg-[#101018] border-l border-white/10 p-6 overflow-y-auto space-y-5">
            <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] pb-4">
              <div className="flex items-center gap-3">
                <img
                  src={selectedUser.avatarUrl || ANIVORA_ASSETS.avatarRonin}
                  alt={selectedUser.username}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl object-cover bg-[#171720]"
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-[#F5F5F7]">
                    {selectedUser.username}
                  </h3>
                  <p className="text-xs font-mono text-[#A1A1AA]">{selectedUser.uid}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserUid(null)}
                aria-label="Close user inspector"
                className="p-1.5 rounded-lg bg-[#171720] text-[#A1A1AA] hover:text-[#F5F5F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-[#171720] rounded-lg p-3 space-y-0.5">
                <p className="text-[#A1A1AA]">Role</p>
                <p className="font-mono font-semibold text-[#F5F5F7]">{selectedUser.role}</p>
              </div>
              <div className="bg-[#171720] rounded-lg p-3 space-y-0.5">
                <p className="text-[#A1A1AA]">Membership Tier</p>
                <p className="font-mono font-semibold text-[#F5F5F7]">
                  {normalizePlanTier(selectedUser.planTier)}
                </p>
              </div>
              <div className="bg-[#171720] rounded-lg p-3 space-y-0.5">
                <p className="text-[#A1A1AA]">Account Standing</p>
                <p className="font-mono font-semibold text-[#FF3655]">
                  {selectedUser.accountStatus || 'ACTIVE'}
                </p>
              </div>
              <div className="bg-[#171720] rounded-lg p-3 space-y-0.5">
                <p className="text-[#A1A1AA]">Progression</p>
                <p className="font-mono font-semibold text-[#F5F5F7] tabular-nums">
                  Lv {selectedUser.level} · {selectedUser.xp} XP
                </p>
              </div>
              <div className="bg-[#171720] rounded-lg p-3 space-y-0.5 col-span-2">
                <p className="text-[#A1A1AA]">Account Created</p>
                <p className="font-mono font-semibold text-[#F5F5F7]">
                  {formatTs(selectedUser.createdAt)} · @{selectedUser.username}
                </p>
              </div>
            </div>

            {selectedUser.bio && (
              <div className="bg-[#171720] rounded-lg p-3 text-xs text-[#A1A1AA]">
                <p className="text-[#F5F5F7] font-medium mb-1">Public Bio</p>
                {selectedUser.bio}
              </div>
            )}

            {selectedUser.moderationNote && (
              <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-lg p-3 text-xs">
                <p className="font-semibold text-[#FF3655]">Active Moderation Note</p>
                <p className="text-[#F5F5F7] mt-1">{selectedUser.moderationNote}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setActionModal({
                    user: selectedUser,
                    nextStatus: selectedUser.accountStatus || 'ACTIVE',
                    actionType: 'WARNING',
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7] hover:border-[#E21B3C]"
              >
                Issue Warning
              </button>
              <button
                type="button"
                disabled={selectedUser.uid === firebaseUser?.uid}
                onClick={() =>
                  setActionModal({
                    user: selectedUser,
                    nextStatus: 'RESTRICTED',
                    actionType: 'RESTRICTION',
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#171720] border border-amber-500/40 text-xs text-amber-300 disabled:opacity-40"
              >
                Restrict Posting
              </button>
              {selectedUser.accountStatus !== 'SUSPENDED' ? (
                <button
                  type="button"
                  disabled={selectedUser.uid === firebaseUser?.uid}
                  onClick={() =>
                    setActionModal({
                      user: selectedUser,
                      nextStatus: 'SUSPENDED',
                      actionType: 'SUSPENSION',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#230910] border border-[#E21B3C]/40 text-xs text-[#FF3655] disabled:opacity-40"
                >
                  Suspend Account
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    setActionModal({
                      user: selectedUser,
                      nextStatus: 'ACTIVE',
                      actionType: 'RESTORE',
                    })
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#171720] border border-emerald-500/40 text-xs text-emerald-400"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Restore Account
                </button>
              )}
            </div>

            <div className="space-y-2 border-t border-white/[0.08] pt-4">
              <h4 className="text-xs font-semibold text-[#F5F5F7] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#E21B3C]" />
                Authorized Public Activity
              </h4>
              <p className="text-xs text-[#A1A1AA] tabular-nums">
                {inspectedPosts.length} community posts · {inspectedParties.length} watch parties ·{' '}
                {inspectedReports.length} linked reports
              </p>
              {inspectedPosts.slice(0, 4).map((p) => (
                <div key={p.id} className="bg-[#171720] rounded p-2.5 text-xs">
                  <p className="font-medium text-[#F5F5F7]">{p.title}</p>
                  <p className="text-[11px] text-[#A1A1AA] line-clamp-1">{p.body}</p>
                </div>
              ))}
            </div>

            {inspectedReports.length > 0 && (
              <div className="space-y-2 border-t border-white/[0.08] pt-4">
                <h4 className="text-xs font-semibold text-[#F5F5F7]">
                  Linked Account Reports ({inspectedReports.length})
                </h4>
                {inspectedReports.slice(0, 5).map((rep) => (
                  <div key={rep.id} className="bg-[#171720] rounded p-2.5 text-xs space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#FF3655]">{rep.targetType} · {rep.status}</span>
                      <span className="text-[#A1A1AA]">{formatTs(rep.createdAt)}</span>
                    </div>
                    <p className="text-[#F5F5F7]/90">{rep.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Account Moderation Reason Modal */}
      {actionModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
          <div className="w-full max-w-md bg-[#101018] border border-white/15 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-[#FF3655]" />
              <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
                {actionModal.actionType} · {actionModal.user.username}
              </h3>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">Mandatory Reason</label>
                <textarea
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Document policy violation or restoration note..."
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">Evidence Reference (optional)</label>
                <input
                  type="text"
                  value={evidence}
                  onChange={(e) => setEvidence(e.target.value)}
                  placeholder="Report ID, post ID, or screenshot note..."
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#F5F5F7]"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={submittingStanding}
                onClick={() => {
                  setActionModal(null);
                  setReason('');
                  setEvidence('');
                }}
                className="px-3.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#A1A1AA] disabled:opacity-40"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submittingStanding}
                onClick={() => void applyStandingAction()}
                className="px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50"
              >
                {submittingStanding ? 'Applying...' : `Confirm ${actionModal.actionType}`}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingRoleChange)}
        title="Confirm Role Change"
        message={
          pendingRoleChange
            ? `Change ${pendingRoleChange.user.username}'s platform role from ${pendingRoleChange.user.role} to ${pendingRoleChange.nextRole}? This immediately updates server-enforced Firestore permissions.`
            : ''
        }
        confirmLabel="Update Role"
        onConfirm={async () => {
          if (!pendingRoleChange) return;
          try {
            await applyRoleChange(pendingRoleChange.user, pendingRoleChange.nextRole);
          } finally {
            setPendingRoleChange(null);
          }
        }}
        onCancel={() => setPendingRoleChange(null)}
      />
    </div>
  );
}
