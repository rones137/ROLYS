import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { multiFactor } from 'firebase/auth';
import { doc, getDocFromServer, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Activity,
  AlertTriangle,
  Bell,
  ClipboardList,
  Database,
  Download,
  KeyRound,
  Lock,
  Save,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { DEFAULT_SYSTEM_SETTINGS, useAuth } from '../../context/AuthContext';
import type { SystemSettingsDoc } from '../../types/anivora';
import type { AdminContextShared } from './adminTypes';
import { ConfirmDialog, downloadTextFile, escapeCsv, formatTs, formatUptime } from './adminTypes';

export function AdminNotificationsSection({ shared }: { shared: AdminContextShared }) {
  const { userPublic, isPrimaryAdmin } = useAuth();
  const { users, userByUid, auditLogs, recordAudit, notifySuccess, notifyError } = shared;
  const canSendAllKinds =
    isPrimaryAdmin || userPublic?.role === 'ADMIN' || userPublic?.role === 'SUPER_ADMIN';

  const [audience, setAudience] = useState<'SINGLE' | 'ALL' | 'STAFF'>('SINGLE');
  const [targetUid, setTargetUid] = useState('');
  const [kind, setKind] = useState<'SYSTEM' | 'COMMUNITY' | 'RELEASE'>('SYSTEM');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmBatchOpen, setConfirmBatchOpen] = useState(false);

  const effectiveKind = canSendAllKinds ? kind : 'SYSTEM';

  const sendToTargets = async () => {
    if (sending) return;
    const cleanTitle = title.trim().slice(0, 95);
    const cleanBody = body.trim().slice(0, 270);
    if (!cleanTitle || !cleanBody) return;

    let recipients = users;
    if (audience === 'SINGLE') {
      if (!targetUid) {
        notifyError('Select a recipient member.');
        return;
      }
      recipients = users.filter((u) => u.uid === targetUid);
    } else if (audience === 'STAFF') {
      recipients = users.filter((u) => u.role !== 'USER');
    }

    if (recipients.length === 0) {
      notifyError('No matching recipients found.');
      return;
    }

    setSending(true);
    try {
      await Promise.all(
        recipients.map((u) => {
          const notifId = `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          return setDoc(doc(db, 'users', u.uid, 'notifications', notifId), {
            uid: u.uid,
            title: cleanTitle,
            body: cleanBody,
            kind: effectiveKind,
            read: false,
            createdAt: serverTimestamp(),
          });
        })
      );

      const label =
        audience === 'SINGLE'
          ? `users/${recipients[0].uid} (${recipients[0].username})`
          : `${audience}_AUDIENCE (${recipients.length} users)`;
      await recordAudit('SYSTEM_NOTICE_SENT', label);
      setTitle('');
      setBody('');
      notifySuccess(`Notification delivered to ${recipients.length} account(s).`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to dispatch notification.');
      handleFirestoreError(err, OperationType.CREATE, 'notifications');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (audience === 'ALL' && users.length > 1) {
      setConfirmBatchOpen(true);
      return;
    }
    void sendToTargets();
  };

  const noticeLogs = useMemo(
    () => auditLogs.filter((l) => l.action.includes('NOTICE')).slice(0, 12),
    [auditLogs]
  );

  return (
    <div className="space-y-6">
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#E21B3C]" />
          <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
            Notification Dispatch Centre
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[#A1A1AA] mb-1">Audience Scope</label>
              <select
                value={audience}
                onChange={(e) => setAudience(e.target.value as typeof audience)}
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
              >
                <option value="SINGLE">Individual Member</option>
                <option value="STAFF">Moderators & Administrators ({users.filter((u) => u.role !== 'USER').length})</option>
                <option value="ALL">All Registered Members ({users.length})</option>
              </select>
            </div>

            {audience === 'SINGLE' ? (
              <div>
                <label className="block text-[#A1A1AA] mb-1">Recipient Member</label>
                <select
                  required
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                >
                  <option value="">Select user...</option>
                  {users.map((u) => (
                    <option key={u.uid} value={u.uid}>
                      {u.username} ({u.role})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[#A1A1AA] mb-1">Selected Cohort</label>
                <div className="bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#A1A1AA]">
                  {audience === 'STAFF' ? 'Elevated staff accounts only' : 'All registered users'}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[#A1A1AA] mb-1">Notification Kind</label>
              <select
                value={effectiveKind}
                disabled={!canSendAllKinds}
                onChange={(e) => setKind(e.target.value as typeof kind)}
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] disabled:opacity-60"
              >
                <option value="SYSTEM">SYSTEM</option>
                {canSendAllKinds && <option value="COMMUNITY">COMMUNITY</option>}
                {canSendAllKinds && <option value="RELEASE">RELEASE</option>}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[#A1A1AA] mb-1">Title *</label>
              <input
                type="text"
                required
                maxLength={95}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Platform announcement or account alert"
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[#A1A1AA] mb-1">Message Body *</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  required
                  maxLength={270}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Delivered directly to recipient in-app notification bells..."
                  className="flex-1 bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7]"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 font-medium text-[#F5F5F7] whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  {sending ? 'Sending...' : 'Dispatch'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </section>

      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
          Recent Notification Dispatches
        </h3>
        {noticeLogs.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">No notification dispatches logged yet.</p>
        ) : (
          <div className="divide-y divide-white/[0.06] text-xs">
            {noticeLogs.map((log) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between gap-3">
                <div>
                  <span className="font-mono text-[#FF3655] mr-2">{log.action}</span>
                  <span className="text-[#F5F5F7]">{log.target}</span>
                  <span className="text-[#A1A1AA] ml-2">
                    by {userByUid.get(log.actorUid)?.username || log.actorUid}
                  </span>
                </div>
                <span className="font-mono text-[#A1A1AA] tabular-nums">{formatTs(log.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmBatchOpen}
        title="Broadcast Notification to All Members?"
        message={`This will send "${title}" to all ${users.length} registered accounts in Firestore.`}
        confirmLabel="Broadcast Now"
        onConfirm={async () => {
          try {
            await sendToTargets();
          } finally {
            setConfirmBatchOpen(false);
          }
        }}
        onCancel={() => setConfirmBatchOpen(false)}
      />
    </div>
  );
}

export function AdminSettingsSection({ shared }: { shared: AdminContextShared }) {
  const { firebaseUser, userPublic, isPrimaryAdmin, systemSettings } = useAuth();
  const { providers, runtime, errorEvents, recordAudit, notifySuccess, notifyError } = shared;
  const canEditSettings =
    isPrimaryAdmin || userPublic?.role === 'ADMIN' || userPublic?.role === 'SUPER_ADMIN';

  const [draft, setDraft] = useState<SystemSettingsDoc>(systemSettings || DEFAULT_SYSTEM_SETTINGS);
  const [saving, setSaving] = useState(false);
  const [healthLatencyMs, setHealthLatencyMs] = useState<number | null>(null);
  const [dbHealth, setDbHealth] = useState<{ status: 'CONNECTED' | 'ERROR' | 'CHECKING'; latencyMs: number | null; detail: string }>({
    status: 'CHECKING',
    latencyMs: null,
    detail: 'Probing Firestore connection...',
  });
  const [probingHealth, setProbingHealth] = useState(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setDraft(systemSettings);
  }, [systemSettings]);

  const probeApiHealth = useCallback(async () => {
    if (!mountedRef.current) return;
    setProbingHealth(true);
    const t0 = performance.now();
    try {
      const res = await fetch('/api/health');
      if (res.ok && mountedRef.current) {
        setHealthLatencyMs(Math.round(performance.now() - t0));
      }
    } catch {
      // Surface via Firestore probe & button state
    } finally {
      // Also probe live Firestore server read latency
      const dbT0 = performance.now();
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
        if (mountedRef.current) {
          setDbHealth({
            status: 'CONNECTED',
            latencyMs: Math.round(performance.now() - dbT0),
            detail: 'Firestore Enterprise server read verified',
          });
        }
      } catch (err) {
        if (mountedRef.current) {
          setDbHealth({
            status: 'ERROR',
            latencyMs: Math.round(performance.now() - dbT0),
            detail: err instanceof Error ? err.message : 'Firestore probe failed',
          });
        }
      }
      if (mountedRef.current) {
        setProbingHealth(false);
      }
    }
  }, []);

  useEffect(() => {
    void probeApiHealth();
  }, [probeApiHealth]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !canEditSettings || saving) return;
    setSaving(true);
    try {
      await setDoc(doc(db, 'systemConfig', 'platform'), {
        maintenanceMode: Boolean(draft.maintenanceMode),
        maintenanceMessage: (draft.maintenanceMessage || '').trim().slice(0, 290),
        registrationsEnabled: Boolean(draft.registrationsEnabled),
        communityPostingEnabled: Boolean(draft.communityPostingEnabled),
        watchPartiesEnabled: Boolean(draft.watchPartiesEnabled),
        aiCompanionEnabled: Boolean(draft.aiCompanionEnabled),
        kidsFilterStrict: Boolean(draft.kidsFilterStrict),
        requireAdminMfaNote: Boolean(draft.requireAdminMfaNote),
        updatedByUid: firebaseUser.uid,
        updatedAt: serverTimestamp(),
      });
      await recordAudit(
        'SYSTEM_SETTINGS_UPDATED',
        `systemConfig/platform (maintenance=${draft.maintenanceMode})`
      );
      notifySuccess('Platform settings saved and applied live.');
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to save platform settings.');
      handleFirestoreError(err, OperationType.WRITE, 'systemConfig/platform');
    } finally {
      setSaving(false);
    }
  };

  const toggles: { key: keyof SystemSettingsDoc; label: string; desc: string }[] = [
    {
      key: 'maintenanceMode',
      label: 'Maintenance Mode',
      desc: 'Blocks general non-admin views with a scheduled maintenance notice while keeping Admin Control Centre live.',
    },
    {
      key: 'communityPostingEnabled',
      label: 'Community Discussions & Reviews',
      desc: 'Controls whether standard members can publish new posts in Community Hub.',
    },
    {
      key: 'watchPartiesEnabled',
      label: 'Watch Parties & Sync Rooms',
      desc: 'Enables or pauses WebSocket watch party room creation and participation.',
    },
    {
      key: 'aiCompanionEnabled',
      label: 'AI Anime Companion',
      desc: 'Enables or pauses natural-language AI catalogue curation.',
    },
    {
      key: 'kidsFilterStrict',
      label: 'Global Strict Kids Filter',
      desc: 'Forces safe mature-content filtering across all sessions platform-wide.',
    },
    {
      key: 'registrationsEnabled',
      label: 'Allow New Account Onboarding',
      desc: 'Signals whether new user onboarding is open.',
    },
  ];

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSaveSettings}
        className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#E21B3C]" />
            <div>
              <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
                Platform Feature Flags & Maintenance Controls
              </h2>
              <p className="text-xs text-[#A1A1AA]">
                Persisted in Firestore (/systemConfig/platform) and applied in real time across active sessions.
              </p>
            </div>
          </div>

          {canEditSettings ? (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-xs font-medium text-[#F5F5F7]"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Platform Config'}
            </button>
          ) : (
            <span className="text-[11px] font-mono text-[#A1A1AA]">
              Read-only · ADMIN role required
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {toggles.map((item) => (
            <label
              key={item.key}
              className={`flex items-start justify-between gap-4 bg-[#171720] border border-white/[0.06] rounded-lg p-4 ${canEditSettings ? 'cursor-pointer' : 'opacity-70'}`}
            >
              <div className="space-y-1">
                <p className="font-medium text-[#F5F5F7]">{item.label}</p>
                <p className="text-[11px] text-[#A1A1AA]">{item.desc}</p>
              </div>
              <input
                type="checkbox"
                disabled={!canEditSettings}
                checked={Boolean(draft[item.key])}
                onChange={(e) => setDraft({ ...draft, [item.key]: e.target.checked })}
                className="accent-[#E21B3C] mt-1 shrink-0"
              />
            </label>
          ))}
        </div>

        <div className="text-xs space-y-1">
          <label className="block text-[#A1A1AA]">Maintenance Banner Message</label>
          <input
            type="text"
            maxLength={290}
            disabled={!canEditSettings}
            value={draft.maintenanceMessage}
            onChange={(e) => setDraft({ ...draft, maintenanceMessage: e.target.value })}
            className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-[#F5F5F7] disabled:opacity-60"
          />
        </div>
      </form>

      {/* Live Runtime & API Health */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Runtime Telemetry & API Health
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void probeApiHealth()}
            disabled={probingHealth}
            className="px-3 py-1.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7]"
          >
            {probingHealth ? 'Pinging...' : `Ping /api/health (${healthLatencyMs ?? '—'} ms)`}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          <div className="bg-[#171720] rounded-lg p-3">
            <p className="text-[#A1A1AA] flex items-center gap-1">
              <Database className="w-3 h-3 text-[#E21B3C]" />
              Firestore DB Health
            </p>
            <p className={`font-mono font-semibold mt-0.5 tabular-nums ${dbHealth.status === 'CONNECTED' ? 'text-emerald-400' : 'text-[#FF3655]'}`}>
              {dbHealth.status} {dbHealth.latencyMs !== null ? `(${dbHealth.latencyMs}ms)` : ''}
            </p>
          </div>
          <div className="bg-[#171720] rounded-lg p-3">
            <p className="text-[#A1A1AA]">Node Environment</p>
            <p className="font-mono font-semibold text-[#F5F5F7] mt-0.5">
              {runtime?.environment || 'development'}
            </p>
          </div>
          <div className="bg-[#171720] rounded-lg p-3">
            <p className="text-[#A1A1AA]">Server Uptime</p>
            <p className="font-mono font-semibold text-[#F5F5F7] tabular-nums mt-0.5">
              {runtime ? formatUptime(runtime.uptimeSeconds) : '—'}
            </p>
          </div>
          <div className="bg-[#171720] rounded-lg p-3">
            <p className="text-[#A1A1AA]">RSS Memory</p>
            <p className="font-mono font-semibold text-[#F5F5F7] tabular-nums mt-0.5">
              {runtime?.memoryRssMb ? `${runtime.memoryRssMb} MB` : '—'}
            </p>
          </div>
          <div className="bg-[#171720] rounded-lg p-3">
            <p className="text-[#A1A1AA]">Configured Providers</p>
            <p className="font-mono font-semibold text-emerald-400 tabular-nums mt-0.5">
              {providers.filter((p) => p.status === 'OPERATIONAL').length}/{providers.length} Operational
            </p>
          </div>
        </div>
      </section>

      {/* Runtime Error Monitoring */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Runtime API Error Monitoring ({errorEvents.length})
            </h3>
          </div>
          <span className="text-[11px] font-mono text-[#A1A1AA]">Server 5xx Event Buffer</span>
        </div>

        {errorEvents.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">
            0 server 5xx API errors recorded in the current runtime window.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] text-xs">
            {errorEvents.map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-[#FF3655] mr-2">HTTP {ev.status}</span>
                  <span className="font-mono text-[#F5F5F7]">{ev.method} {ev.path}</span>
                  <p className="text-[11px] text-[#A1A1AA]">{ev.detail}</p>
                </div>
                <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function AdminSecuritySection({ shared }: { shared: AdminContextShared }) {
  const { firebaseUser, isPrimaryAdmin } = useAuth();
  const { auditLogs, userByUid, securityPosture, securityEvents } = shared;
  const [search, setSearch] = useState('');

  const mfaFactors = useMemo(() => {
    if (!firebaseUser) return [];
    try {
      return multiFactor(firebaseUser).enrolledFactors || [];
    } catch {
      return [];
    }
  }, [firebaseUser]);

  const filteredLogs = useMemo(() => {
    if (!search.trim()) return auditLogs;
    const q = search.trim().toLowerCase();
    return auditLogs.filter((l) => {
      const actor = userByUid.get(l.actorUid)?.username || '';
      return (
        l.action.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q) ||
        actor.toLowerCase().includes(q)
      );
    });
  }, [auditLogs, userByUid, search]);

  const handleExportCsv = () => {
    const header = ['id', 'action', 'target', 'actorUid', 'actorName', 'timestamp'].join(',');
    const rows = filteredLogs.map((l) =>
      [
        escapeCsv(l.id),
        escapeCsv(l.action),
        escapeCsv(l.target),
        escapeCsv(l.actorUid),
        escapeCsv(userByUid.get(l.actorUid)?.username || ''),
        escapeCsv(formatTs(l.createdAt)),
      ].join(',')
    );
    downloadTextFile(
      `anivora-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      [header, ...rows].join('\n'),
      'text/csv'
    );
  };

  const handleExportJson = () => {
    downloadTextFile(
      `anivora-audit-logs-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(filteredLogs, null, 2),
      'application/json'
    );
  };

  return (
    <div className="space-y-6">
      {/* Security Posture & Admin MFA Status */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
              Session Verification & MFA Readiness
            </h2>
          </div>

          <div className="space-y-2.5 text-xs">
            <div className="bg-[#171720] rounded-lg p-3 flex items-center justify-between">
              <span className="text-[#A1A1AA]">Verified Email Identity</span>
              <span className="font-mono text-emerald-400">
                {firebaseUser?.email} ({firebaseUser?.emailVerified ? 'VERIFIED' : 'UNVERIFIED'})
              </span>
            </div>
            <div className="bg-[#171720] rounded-lg p-3 flex items-center justify-between">
              <span className="text-[#A1A1AA]">Firebase Multi-Factor Enrollment</span>
              <span className={`font-mono ${mfaFactors.length > 0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                {mfaFactors.length > 0 ? `${mfaFactors.length} Enrolled Factor(s)` : '0 Enrolled (Google 2SV recommended)'}
              </span>
            </div>
            <div className="bg-[#171720] rounded-lg p-3 flex items-center justify-between">
              <span className="text-[#A1A1AA]">API Rate Limiting & Iframe Headers</span>
              <span className="font-mono text-emerald-400">
                {securityPosture?.rateLimitingEnabled ? 'ENFORCED' : 'CHECKING'}
              </span>
            </div>
            <div className="bg-[#171720] rounded-lg p-3 flex items-center justify-between">
              <span className="text-[#A1A1AA]">Firebase Project / Database</span>
              <span className="font-mono text-[#F5F5F7] truncate max-w-[230px]">
                {securityPosture?.firebaseProjectId || 'gen-lang-client-0936438886'}
              </span>
            </div>
          </div>
        </section>

        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
              Server-Enforced Role Permission Matrix
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2 pr-3">Capability</th>
                  <th className="py-2 px-2 text-center">USER</th>
                  <th className="py-2 px-2 text-center">MOD</th>
                  <th className="py-2 px-2 text-center">ADMIN</th>
                  <th className="py-2 pl-2 text-center">SUPER</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {[
                  ['Library, Reviews & Parties', 'Yes', 'Yes', 'Yes', 'Yes'],
                  ['Moderate Reports & Suspend', 'No', 'Yes', 'Yes', 'Yes'],
                  ['Publish Rights-Verified CMS', 'No', 'No', 'Yes', 'Yes'],
                  ['System Settings & Role Changes', 'No', 'No', 'Yes', 'Yes'],
                  ['Cross-Tenant Audit / Ticket List', 'No', 'No', 'No', 'Primary'],
                ].map(([cap, u, m, a, s]) => (
                  <tr key={cap}>
                    <td className="py-2 pr-3 text-[#F5F5F7]">{cap}</td>
                    <td className="py-2 px-2 text-center text-[#A1A1AA]">{u}</td>
                    <td className="py-2 px-2 text-center text-[#A1A1AA]">{m}</td>
                    <td className="py-2 px-2 text-center text-emerald-400">{a}</td>
                    <td className="py-2 pl-2 text-center text-[#FF3655]">{s}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Searchable & Exportable Audit Trail */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ClipboardList className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Security & Administrative Audit Logs ({filteredLogs.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter action, target, actor..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#171720] border border-white/10 rounded-lg text-[#F5F5F7]"
              />
            </div>
            <button
              type="button"
              disabled={!isPrimaryAdmin || filteredLogs.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7] disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              disabled={!isPrimaryAdmin || filteredLogs.length === 0}
              onClick={handleExportJson}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#171720] border border-white/10 text-xs text-[#F5F5F7] disabled:opacity-40"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              JSON
            </button>
          </div>
        </div>

        {!isPrimaryAdmin ? (
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 flex items-center gap-2 text-xs text-[#A1A1AA]">
            <Shield className="w-4 h-4 text-[#FF3655]" />
            Audit log queries across all actors are restricted to the Primary Super Admin account.
          </div>
        ) : filteredLogs.length === 0 ? (
          <p className="text-xs text-[#A1A1AA] py-6 text-center">No audit entries match your search.</p>
        ) : (
          <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2.5 pr-4">Action</th>
                  <th className="py-2.5 pr-4">Target</th>
                  <th className="py-2.5 pr-4">Actor</th>
                  <th className="py-2.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#171720]/40">
                    <td className="py-2.5 pr-4 font-mono text-[#FF3655]">{log.action}</td>
                    <td className="py-2.5 pr-4 text-[#F5F5F7]">{log.target}</td>
                    <td className="py-2.5 pr-4 text-[#A1A1AA]">
                      {userByUid.get(log.actorUid)?.username || log.actorUid}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-[#A1A1AA]">
                      {formatTs(log.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Live Security Events (401 / 403 / 429 Rejections) */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-base font-semibold text-[#F5F5F7]">
              Live Security Events & Access Rejections ({securityEvents.length})
            </h2>
          </div>
          <span className="text-[11px] font-mono text-[#A1A1AA]">HTTP 401 / 403 / 429 Buffer</span>
        </div>

        {securityEvents.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">
            No unauthorized access rejections or rate-limit triggers recorded in the current server uptime window.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06] text-xs max-h-56 overflow-y-auto">
            {securityEvents.map((ev) => (
              <div key={ev.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-[#FF3655] mr-2">HTTP {ev.status}</span>
                  <span className="font-mono text-[#F5F5F7]">{ev.method} {ev.path}</span>
                  <span className="text-[#A1A1AA] ml-2">· {ev.detail}</span>
                </div>
                <span className="font-mono text-[11px] text-[#A1A1AA] tabular-nums shrink-0">
                  {new Date(ev.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
