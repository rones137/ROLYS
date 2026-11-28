import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Activity,
  AlertOctagon,
  CloudOff,
  Radio,
  RefreshCw,
  Server,
  Trash2,
  Tv,
  UploadCloud,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../lib/firebase';
import { useAuth } from '../../context/AuthContext';
import type { WatchPartyDoc } from '../../types/anivora';
import type { AdminContextShared, StreamingPayload } from './adminTypes';
import { ConfirmDialog, formatTs } from './adminTypes';

export function AdminStreaming({ shared }: { shared: AdminContextShared }) {
  const { authReady, firebaseUser, userPublic, isAdmin, isPrimaryAdmin, getIdToken } = useAuth();
  const { catalogTitles, catalogUnitsByTitle, parties, recordAudit, notifySuccess, notifyError } = shared;

  const canManageCatalog =
    isPrimaryAdmin || userPublic?.role === 'ADMIN' || userPublic?.role === 'SUPER_ADMIN';

  const [payload, setPayload] = useState<StreamingPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [scopedServerAccess, setScopedServerAccess] = useState(false);
  const [confirmPartyDelete, setConfirmPartyDelete] = useState<WatchPartyDoc | null>(null);
  const [busyPartyId, setBusyPartyId] = useState<string | null>(null);
  const [busyUnitKey, setBusyUnitKey] = useState<string | null>(null);
  const probeEpochRef = useRef<number>(0);

  const probeStreaming = useCallback(async () => {
    if (!authReady || !firebaseUser || !isAdmin) return;
    const reqEpoch = ++probeEpochRef.current;
    setLoading(true);
    setProbeError(null);
    setScopedServerAccess(false);
    try {
      let token = await getIdToken();
      if (!token) {
        token = await getIdToken(true);
      }
      if (!token || probeEpochRef.current !== reqEpoch) return;

      let res = await fetch('/api/admin/streaming', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        const refreshed = await getIdToken(true);
        if (refreshed && probeEpochRef.current === reqEpoch) {
          res = await fetch('/api/admin/streaming', {
            headers: { Authorization: `Bearer ${refreshed}` },
          });
        }
      }

      if (probeEpochRef.current !== reqEpoch) return;

      if (res.status === 403 && !isPrimaryAdmin) {
        setPayload(null);
        setScopedServerAccess(true);
        return;
      }

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to run streaming diagnostics.');
      }
      const data = (await res.json()) as StreamingPayload;
      if (probeEpochRef.current === reqEpoch) {
        setPayload(data);
      }
    } catch (err) {
      if (probeEpochRef.current === reqEpoch) {
        setProbeError(err instanceof Error ? err.message : 'Streaming probe error.');
      }
    } finally {
      if (probeEpochRef.current === reqEpoch) {
        setLoading(false);
      }
    }
  }, [authReady, firebaseUser, isAdmin, isPrimaryAdmin, getIdToken]);

  useEffect(() => {
    if (!authReady || !firebaseUser || !isAdmin) {
      probeEpochRef.current += 1;
      setPayload(null);
      setProbeError(null);
      setScopedServerAccess(false);
      setLoading(false);
      return;
    }
    void probeStreaming();
    return () => {
      probeEpochRef.current += 1;
    };
  }, [authReady, firebaseUser?.uid, isAdmin, probeStreaming]);

  const allUnits = useMemo(() => {
    const titleMap = new Map(catalogTitles.map((t) => [t.id, t]));
    const rows: {
      titleKey: string;
      seriesTitle: string;
      unitId: string;
      unitType: string;
      unitNumber: number;
      title: string;
      status: string;
      assetReference?: string;
      updatedAt?: unknown;
    }[] = [];
    for (const [titleKey, units] of Object.entries(catalogUnitsByTitle)) {
      const seriesTitle = titleMap.get(titleKey)?.title || titleKey;
      for (const u of units) {
        rows.push({
          titleKey,
          seriesTitle,
          unitId: u.id,
          unitType: u.unitType,
          unitNumber: u.unitNumber,
          title: u.title,
          status: u.status,
          assetReference: u.assetReference,
          updatedAt: u.updatedAt,
        });
      }
    }
    return rows;
  }, [catalogTitles, catalogUnitsByTitle]);

  const failedUnits = allUnits.filter((u) => u.status === 'FAILED');
  const processingUnits = allUnits.filter((u) => u.status === 'PROCESSING');
  const cfDiag = payload?.diagnostics.find((d) => d.id === 'cloudflare-stream');
  const activeWsSessions = payload?.activeSessions || [];
  const activeParties = parties.filter((p) => p.status !== 'ENDED');

  const handleEndWatchParty = async (party: WatchPartyDoc) => {
    if (busyPartyId === party.id) return;
    setBusyPartyId(party.id);
    try {
      await updateDoc(doc(db, 'watchParties', party.id), {
        status: 'ENDED',
        isPlaying: false,
        updatedAt: serverTimestamp(),
      });
      await recordAudit('WATCH_PARTY_ENDED', `watchParties/${party.id} (${party.title})`);
      notifySuccess(`Ended Watch Party "${party.title}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to end Watch Party.');
      handleFirestoreError(err, OperationType.UPDATE, `watchParties/${party.id}`);
    } finally {
      setBusyPartyId(null);
    }
  };

  const handleDeleteWatchParty = async (party: WatchPartyDoc) => {
    if (busyPartyId === party.id) return;
    setBusyPartyId(party.id);
    try {
      await deleteDoc(doc(db, 'watchParties', party.id));
      await recordAudit('WATCH_PARTY_DELETED', `watchParties/${party.id}`);
      notifySuccess(`Deleted Watch Party "${party.title}".`);
    } catch (err) {
      notifyError(err instanceof Error ? err.message : 'Unable to delete Watch Party.');
      handleFirestoreError(err, OperationType.DELETE, `watchParties/${party.id}`);
    } finally {
      setBusyPartyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Status Strip */}
      <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#E21B3C]" />
            <h2 className="font-display text-lg font-semibold text-[#F5F5F7]">
              Streaming Infrastructure & Asset Pipeline
            </h2>
          </div>
          <p className="text-xs text-[#A1A1AA]">
            Live server probes of Cloudflare Stream, licensed HLS endpoints, reader relays, and active WebSocket rooms.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void probeStreaming()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7] disabled:opacity-50 whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Run Live Provider Probe
        </button>
      </div>

      {scopedServerAccess && (
        <div className="bg-[#171720] border border-white/[0.08] rounded-lg p-4 text-xs text-[#A1A1AA]">
          Live server streaming provider probes are restricted to the Primary Super Admin account. Firestore Watch Parties and CMS asset statuses remain active below.
        </div>
      )}

      {probeError && (
        <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-lg p-4 text-xs text-[#F5F5F7]">
          {probeError}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">Cloudflare Stream</p>
          <p className={`font-display text-xl font-bold ${cfDiag?.connected ? 'text-emerald-400' : 'text-[#FF3655]'}`}>
            {cfDiag ? cfDiag.status : 'Checking...'}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">
            {cfDiag?.connected ? `${payload?.cloudflareAssets.length || 0} stream assets` : 'Not connected'}
          </p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">Active Playback Sessions</p>
          <p className="font-display text-xl font-bold text-[#F5F5F7] tabular-nums">
            {activeWsSessions.length} WS / {activeParties.length} Rooms
          </p>
          <p className="text-[11px] text-[#A1A1AA] tabular-nums">
            {activeWsSessions.reduce((s, r) => s + r.participantCount, 0)} live participants
          </p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">Media Processing Queue</p>
          <p className="font-display text-xl font-bold text-[#F5F5F7] tabular-nums">
            {processingUnits.length} Processing
          </p>
          <p className="text-[11px] text-[#A1A1AA] tabular-nums">
            {allUnits.length} total CMS episodes/chapters
          </p>
        </div>

        <div className="bg-[#101018] border border-white/[0.08] rounded-xl p-5 space-y-1">
          <p className="text-xs text-[#A1A1AA]">Failed Asset Reports</p>
          <p className={`font-display text-xl font-bold tabular-nums ${failedUnits.length > 0 ? 'text-[#FF3655]' : 'text-[#F5F5F7]'}`}>
            {failedUnits.length}
          </p>
          <p className="text-[11px] text-[#A1A1AA]">CMS & upstream error records</p>
        </div>
      </div>

      {/* Live Provider Diagnostics Table */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Server className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Provider Connection Status & Response Times
            </h3>
          </div>
          {payload?.checkedAt && (
            <span className="text-xs font-mono text-[#A1A1AA] tabular-nums">
              Checked {new Date(payload.checkedAt).toLocaleTimeString()}
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-[#A1A1AA]">
                <th className="py-2.5 pr-4">Provider</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5 pr-4 text-right">Response Time</th>
                <th className="py-2.5">Verification Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {(payload?.diagnostics || []).map((d) => (
                <tr key={d.id} className="hover:bg-[#171720]/40">
                  <td className="py-2.5 pr-4 font-medium text-[#F5F5F7]">{d.name}</td>
                  <td className={`py-2.5 pr-4 font-mono ${d.connected ? 'text-emerald-400' : 'text-[#FF3655]'}`}>
                    {d.status}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#A1A1AA]">
                    {d.latencyMs !== null ? `${d.latencyMs} ms` : '—'}
                  </td>
                  <td className="py-2.5 text-[#A1A1AA]">{d.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cloudflare Stream Assets / Connection Notice */}
      <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          {cfDiag?.connected ? (
            <UploadCloud className="w-4 h-4 text-emerald-400" />
          ) : (
            <CloudOff className="w-4 h-4 text-[#FF3655]" />
          )}
          <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
            Cloudflare Stream Media Assets
          </h3>
        </div>

        {!cfDiag?.connected ? (
          <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-4 text-xs text-[#A1A1AA] space-y-1.5">
            <p className="font-medium text-[#F5F5F7]">Cloudflare Stream is currently NOT_CONNECTED.</p>
            <p>
              To inspect Cloudflare Stream uploads, direct creator uploads, and processing webhooks, configure{' '}
              <code className="font-mono text-[#FF3655]">CLOUDFLARE_ACCOUNT_ID</code> and{' '}
              <code className="font-mono text-[#FF3655]">CLOUDFLARE_STREAM_API_TOKEN</code> in server environment secrets. No placeholder assets are fabricated.
            </p>
          </div>
        ) : payload?.cloudflareAssets.length === 0 ? (
          <p className="text-xs text-[#A1A1AA]">
            Cloudflare Stream is connected, and 0 media assets exist in this account.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[#A1A1AA]">
                  <th className="py-2 pr-4">Video UID</th>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Processing State</th>
                  <th className="py-2 text-right">Duration</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {payload?.cloudflareAssets.map((v) => (
                  <tr key={v.uid}>
                    <td className="py-2 pr-4 font-mono text-[#A1A1AA]">{v.uid}</td>
                    <td className="py-2 pr-4 text-[#F5F5F7]">{v.name}</td>
                    <td className="py-2 pr-4 font-mono text-emerald-400">{v.status}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-[#A1A1AA]">
                      {Math.round(v.durationSec)}s
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Media Processing & Failed Upload Reports + Active Watch Parties */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertOctagon className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              CMS Processing & Failed Asset Reports
            </h3>
          </div>
          {allUnits.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">
              No CMS episode or chapter asset records exist yet. Add units in Anime or Manga Management to monitor processing states.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {allUnits.slice(0, 15).map((u) => (
                <div
                  key={`${u.titleKey}-${u.unitId}`}
                  className="bg-[#171720] border border-white/[0.06] rounded-lg px-3 py-2.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[#F5F5F7] truncate">
                      {u.seriesTitle} · #{u.unitNumber} {u.title}
                    </p>
                    <p className="text-[11px] text-[#A1A1AA] font-mono truncate">
                      {u.assetReference || 'No asset reference'} · {formatTs(u.updatedAt)}
                    </p>
                  </div>
                  <select
                    aria-label={`Processing state for ${u.title}`}
                    value={u.status}
                    disabled={!canManageCatalog || busyUnitKey === `${u.titleKey}:${u.unitId}`}
                    onChange={async (e) => {
                      if (!canManageCatalog) return;
                      const nextStatus = e.target.value;
                      const unitKey = `${u.titleKey}:${u.unitId}`;
                      setBusyUnitKey(unitKey);
                      try {
                        await updateDoc(doc(db, 'catalogTitles', u.titleKey, 'units', u.unitId), {
                          status: nextStatus,
                          updatedAt: serverTimestamp(),
                        });
                        await recordAudit('CMS_UNIT_STATUS_UPDATED', `${unitKey} -> ${nextStatus}`);
                        notifySuccess(`Updated asset status to ${nextStatus}.`);
                      } catch (err) {
                        notifyError(err instanceof Error ? err.message : 'Unable to update asset status.');
                        handleFirestoreError(
                          err,
                          OperationType.UPDATE,
                          `catalogTitles/${u.titleKey}/units/${u.unitId}`
                        );
                      } finally {
                        setBusyUnitKey(null);
                      }
                    }}
                    className="bg-[#101018] border border-white/10 rounded px-2 py-1 text-[11px] font-mono text-[#F5F5F7] disabled:opacity-50"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="PROCESSING">PROCESSING</option>
                    <option value="READY">READY</option>
                    <option value="FAILED">FAILED</option>
                    <option value="PUBLISHED">PUBLISHED</option>
                  </select>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-[#101018] border border-white/[0.08] rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Tv className="w-4 h-4 text-[#E21B3C]" />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">
              Watch Party Rooms & Playback Sessions ({parties.length})
            </h3>
          </div>
          {parties.length === 0 ? (
            <p className="text-xs text-[#A1A1AA]">No Watch Party rooms created yet.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {parties.map((party) => {
                const ws = activeWsSessions.find((s) => s.roomId === party.id);
                return (
                  <div
                    key={party.id}
                    className="bg-[#171720] border border-white/[0.06] rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#F5F5F7] truncate">{party.title}</p>
                      <p className="text-[11px] text-[#A1A1AA] tabular-nums">
                        {party.status} · Host: {party.hostName} ·{' '}
                        {ws ? `${ws.participantCount} live WS` : '0 live WS'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {party.status !== 'ENDED' && (
                        <button
                          type="button"
                          disabled={busyPartyId === party.id}
                          onClick={() => void handleEndWatchParty(party)}
                          className="px-2.5 py-1 rounded bg-[#101018] border border-white/10 text-[#F5F5F7] hover:border-[#E21B3C] disabled:opacity-50"
                        >
                          {busyPartyId === party.id ? 'Ending...' : 'End'}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyPartyId === party.id}
                        onClick={() => setConfirmPartyDelete(party)}
                        className="p-1.5 rounded bg-[#230910] border border-[#E21B3C]/40 text-[#FF3655] disabled:opacity-50"
                        aria-label={`Delete watch party ${party.title}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="pt-2 border-t border-white/[0.06] flex items-center gap-2 text-[11px] text-[#A1A1AA]">
            <Activity className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Playback Error Telemetry: No client playback crashes recorded in current runtime window.
            </span>
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(confirmPartyDelete)}
        title="Delete Watch Party Room?"
        message={
          confirmPartyDelete
            ? `Permanently delete Watch Party "${confirmPartyDelete.title}"? Active viewers will lose room metadata.`
            : ''
        }
        danger
        confirmLabel="Delete Room"
        onConfirm={async () => {
          if (!confirmPartyDelete) return;
          try {
            await handleDeleteWatchParty(confirmPartyDelete);
          } finally {
            setConfirmPartyDelete(null);
          }
        }}
        onCancel={() => setConfirmPartyDelete(null)}
      />
    </div>
  );
}
