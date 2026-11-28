import React from 'react';
import { AlertTriangle, X } from 'lucide-react';
import type {
  CatalogTitleDoc,
  CatalogUnitDoc,
  CommunityPostDoc,
  ModerationActionDoc,
  PlanPricingConfigDoc,
  PlanTier,
  PromoOfferConfig,
  StreamingDiagnosticItem,
  SubscriptionRecordDoc,
  SubscriptionTierDefinition,
  SupportTicketDoc,
  UserPublicDoc,
  WatchPartyDoc,
} from '../../types/anivora';

export type ControlCentreSection =
  | 'overview'
  | 'users'
  | 'anime'
  | 'manga'
  | 'streaming'
  | 'moderation'
  | 'quiz'
  | 'analytics'
  | 'memberships'
  | 'notifications'
  | 'settings'
  | 'security';

export interface ReportItem {
  id: string;
  reporterUid: string;
  targetType: 'POST' | 'REPLY' | 'USER' | 'PARTY';
  targetId: string;
  reason: string;
  status: 'OPEN' | 'REVIEWED' | 'DISMISSED';
  createdAt?: unknown;
}

export interface AuditLogItem {
  id: string;
  actorUid: string;
  action: string;
  target: string;
  createdAt?: unknown;
}

export interface ProviderStatus {
  name: string;
  status: string;
  mode: string;
}

export interface ActiveSessionTelemetry {
  roomId: string;
  participantCount: number;
  isPlaying: boolean;
  playbackTimeSec: number;
  participants?: { uid: string; name: string; isHost: boolean }[];
}

export interface RuntimeTelemetry {
  uptimeSeconds: number;
  activeWatchPartyRooms: number;
  connectedWatchPartyClients: number;
  environment: string;
  nodeVersion?: string;
  memoryRssMb?: number;
  sessions?: ActiveSessionTelemetry[];
}

export interface SecurityPosture {
  firebaseProjectId: string;
  firestoreDatabaseId: string;
  iframeSafeHeaders: boolean;
  rateLimitingEnabled: boolean;
  paidMembershipsLocked: boolean;
  cloudflareConnected: boolean;
}

export interface StreamingPayload {
  diagnostics: StreamingDiagnosticItem[];
  cloudflareAssets: {
    uid: string;
    name: string;
    status: string;
    durationSec: number;
    created: string;
  }[];
  activeSessions: ActiveSessionTelemetry[];
  checkedAt: string;
}

export interface PaymentsPayload {
  paidActivationAllowed: boolean;
  verifiedRevenueUsd: number;
  mrrUsd: number;
  metrics: {
    activeSubscriptions: number;
    cancelledSubscriptions: number;
    succeededTransactions: number;
    failedTransactions: number;
    refundedTransactions: number;
  };
  methodBreakdown: Record<'VISA' | 'MASTERCARD' | 'APPLE_PAY' | 'GOOGLE_PAY' | 'PAYPAL', number>;
  gateways: {
    id: string;
    name: string;
    region: string;
    merchantEligibilityNote?: string;
    supportedMethods?: string[];
    supportsRecurring?: boolean;
    settlementCurrencies?: string[];
    connected: boolean;
    status: string;
    missingCredentials?: string[];
    detail: string;
  }[];
  pricingConfig?: PlanPricingConfigDoc;
  proposedPlans: {
    id: string;
    name: string;
    priceMonthlyUsd: number;
    priceYearlyUsd?: number;
    priceKesApprox: string;
    audience: string;
    features: string[];
    activeInPreview: boolean;
    isProposal?: boolean;
  }[];
  tierDefinitions?: SubscriptionTierDefinition[];
  promoOffers?: PromoOfferConfig[];
  contentAccessOverrides?: Record<string, PlanTier>;
  adminOverrides?: {
    uid: string;
    planTier?: PlanTier;
    suspended?: boolean;
    reason?: string;
    updatedByUid: string;
    updatedAt: string;
  }[];
  subscriptions?: SubscriptionRecordDoc[];
  transactions: {
    id: string;
    uid: string;
    username?: string;
    planTier: string;
    provider: string;
    paymentMethod: string;
    currency: string;
    subtotalAmount: number;
    taxAmount: number;
    totalAmount: number;
    processingFeeUsd: number;
    status: string;
    invoiceNumber?: string;
    countryCode?: string;
    createdAt?: unknown;
  }[];
  invoices: {
    invoiceNumber: string;
    uid: string;
    transactionId: string;
    planTier: string;
    paymentMethod: string;
    currency: string;
    subtotalAmount: number;
    taxAmount: number;
    totalAmount: number;
    status: string;
    issuedAt: string;
  }[];
  refunds: unknown[];
  cancellations: unknown[];
  webhooks: {
    id: string;
    provider: string;
    eventType: string;
    signatureVerified: boolean;
    idempotentDuplicate: boolean;
    status: string;
    detail: string;
    receivedAt: string;
  }[];
  settlements: {
    id: string;
    provider: string;
    settlementCurrency: string;
    grossAmount: number;
    processingFees: number;
    refundsAndChargebacks: number;
    netSettledAmount: number;
    transactionCount: number;
    status: string;
    settledAt?: string;
  }[];
  notice: string;
  checkedAt: string;
}

export interface RuntimeEventItem {
  id: string;
  status: number;
  method: string;
  path: string;
  detail: string;
  timestamp: string;
}

export interface AdminContextShared {
  users: UserPublicDoc[];
  userByUid: Map<string, UserPublicDoc>;
  posts: CommunityPostDoc[];
  parties: WatchPartyDoc[];
  reports: ReportItem[];
  auditLogs: AuditLogItem[];
  moderationActions: ModerationActionDoc[];
  supportTickets: SupportTicketDoc[];
  catalogTitles: CatalogTitleDoc[];
  catalogUnitsByTitle: Record<string, CatalogUnitDoc[]>;
  providers: ProviderStatus[];
  runtime: RuntimeTelemetry | null;
  securityPosture: SecurityPosture | null;
  securityEvents: RuntimeEventItem[];
  errorEvents: RuntimeEventItem[];
  serverTime: string | null;
  statusLoading: boolean;
  refreshStatus: () => Promise<void>;
  recordAudit: (action: string, target: string) => Promise<void>;
  notifySuccess: (msg: string) => void;
  notifyError: (msg: string) => void;
}

export function toMillis(ts: unknown): number {
  if (
    ts &&
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export function formatTs(ts: unknown): string {
  const ms = toMillis(ts);
  if (!ms) return 'Pending timestamp';
  return new Date(ms).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins}m ${sec % 60}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function escapeCsv(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export interface ChartDatum {
  label: string;
  value: number;
  hint?: string;
}

export function MiniBarChart({
  data,
  height = 148,
  emptyText = 'No recorded events in this window.',
}: {
  data: ChartDatum[];
  height?: number;
  emptyText?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = React.useState<number | null>(null);
  const total = data.reduce((acc, d) => acc + d.value, 0);
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  if (data.length === 0 || total === 0) {
    return (
      <div
        className="flex items-center justify-center border border-white/[0.06] rounded-lg bg-[#171720]/50 text-xs text-[#A1A1AA]"
        style={{ height }}
      >
        {emptyText}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] min-h-[18px]">
        <span className="tabular-nums">
          {hoveredIdx !== null && data[hoveredIdx]
            ? `${data[hoveredIdx].label}: ${data[hoveredIdx].value}${data[hoveredIdx].hint ? ` (${data[hoveredIdx].hint})` : ''}`
            : `Peak interval: ${maxVal} · Total: ${total}`}
        </span>
        <span className="font-mono tabular-nums">{data.length} buckets</span>
      </div>

      <svg
        viewBox={`0 0 ${Math.max(280, data.length * 36)} ${height}`}
        className="w-full overflow-visible"
        style={{ height }}
        role="img"
        aria-label="Activity bar chart"
      >
        {/* Subtle horizontal baseline grid */}
        <line
          x1="0"
          y1={height - 22}
          x2={Math.max(280, data.length * 36)}
          y2={height - 22}
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="1"
        />
        {data.map((d, idx) => {
          const width = Math.max(280, data.length * 36);
          const colW = width / data.length;
          const barW = Math.max(10, Math.min(26, colW - 10));
          const x = idx * colW + (colW - barW) / 2;
          const usableH = height - 34;
          const barH = d.value > 0 ? Math.max(4, Math.round((d.value / maxVal) * usableH)) : 2;
          const y = height - 22 - barH;
          const isHovered = hoveredIdx === idx;
          return (
            <g
              key={`${d.label}-${idx}`}
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              className="cursor-pointer"
            >
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx="3"
                fill={d.value === 0 ? 'rgba(255,255,255,0.06)' : isHovered ? '#FF3655' : '#E21B3C'}
              />
              <text
                x={x + barW / 2}
                y={height - 6}
                textAnchor="middle"
                fill="#A1A1AA"
                fontSize="9"
                fontFamily="monospace"
              >
                {d.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}) {
  const [confirming, setConfirming] = React.useState(false);

  React.useEffect(() => {
    if (!open) setConfirming(false);
  }, [open]);

  if (!open) return null;

  const handleConfirmClick = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      await Promise.resolve(onConfirm());
    } catch {
      // Errors are surfaced by callers via notifyError / handleFirestoreError
    } finally {
      setConfirming(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="w-full max-w-md bg-[#101018] border border-white/15 rounded-xl p-6 space-y-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className={`w-5 h-5 shrink-0 ${danger ? 'text-[#FF3655]' : 'text-[#E21B3C]'}`} />
            <h3 className="font-display text-base font-semibold text-[#F5F5F7]">{title}</h3>
          </div>
          <button
            type="button"
            disabled={confirming}
            onClick={onCancel}
            aria-label="Close confirmation dialog"
            className="text-[#A1A1AA] hover:text-[#F5F5F7] disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-[#A1A1AA] leading-relaxed">{message}</p>
        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            disabled={confirming}
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg bg-[#171720] border border-white/10 text-xs font-medium text-[#A1A1AA] hover:text-[#F5F5F7] disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={confirming}
            onClick={() => void handleConfirmClick()}
            className={`px-4 py-2 rounded-lg text-xs font-medium text-[#F5F5F7] disabled:opacity-50 ${
              danger ? 'bg-[#E21B3C] hover:bg-[#FF3655]' : 'bg-[#B11226] hover:bg-[#E21B3C]'
            }`}
          >
            {confirming ? 'Processing...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
