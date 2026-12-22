import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Box,
  Layers,
  PackageCheck,
  Plus,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { LiquidCard } from '../components/LiquidCard';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { createApi } from '../lib/api';

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, accessToken, isPreviewMode } = useAuth();
  const { resolvedMode } = useTheme();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', isPreviewMode],
    queryFn: () => api.getDashboard(),
  });

  if (isError) {
    return (
      <LiquidCard strong className="p-8 max-w-lg mx-auto text-center space-y-4">
        <div className="w-11 h-11 rounded-2xl mx-auto flex items-center justify-center" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-bold">Could not load dashboard</h2>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {error instanceof Error ? error.message : 'Unable to fetch data from Supabase.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refetch()}
          className="liquid-btn-primary px-5 py-2.5 rounded-full text-xs font-semibold"
        >
          Retry
        </button>
      </LiquidCard>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="grid grid-cols-12 gap-4">
        {[...Array(6)].map((_, i) => (
          <div key={i} className={`h-36 rounded-3xl liquid-glass animate-pulse ${i === 0 ? 'col-span-12 lg:col-span-5' : i < 4 ? 'col-span-4 lg:col-span-2' : 'col-span-12 lg:col-span-6'}`} />
        ))}
      </div>
    );
  }

  const { kpis, thresholds, stock_by_category, expiry_status, next_fefo, fefo_watchlist } = data;
  const totalBatches = Math.max(1, kpis.total_batches);
  const safePct = (kpis.safe_batches / totalBatches) * 100;
  const nearPct = (kpis.near_expiry_batches / totalBatches) * 100;
  const expPct = (kpis.expired_batches / totalBatches) * 100;
  const isDark = resolvedMode === 'dark';

  return (
    <div className="space-y-4">
      {/* Compact hero header */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
            Inventory Overview
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Dashboard</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Live expiry &amp; stock health across every medicine batch, prioritized by FEFO.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/billing')}
            className="px-4 py-2 rounded-full liquid-glass text-xs font-semibold inline-flex items-center gap-1.5 hover:scale-[1.02] transition-transform"
          >
            POS Billing
            <ArrowUpRight className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/transactions?tab=dispense')}
            className="px-4 py-2 rounded-full liquid-glass text-xs font-semibold inline-flex items-center gap-1.5 hover:scale-[1.02] transition-transform"
          >
            FEFO Dispense
            <ArrowUpRight className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          </button>
          <button
            type="button"
            onClick={() => navigate('/medicines?add=1')}
            className="liquid-btn-primary px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            Add medicine
          </button>
        </div>
      </div>

      {/* Asymmetric Floating Bento Grid */}
      <div className="grid grid-cols-12 gap-4">
        {/* Hero Inventory Health Card */}
        <LiquidCard strong className="col-span-12 lg:col-span-5 p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Inventory Health
            </span>
            <StatusBadge tone="safe" label={`${kpis.safe_percentage}% Safe`} dot />
          </div>
          <div>
            <div className="text-4xl font-extrabold tracking-tight tabular-nums">
              {kpis.total_valid_units.toLocaleString()}
            </div>
            <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              valid units across <strong style={{ color: 'var(--text-primary)' }}>{kpis.total_medicines}</strong> medicines ·{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{kpis.total_batches}</strong> batches tracked
            </div>
          </div>
          <div className="space-y-2">
            <div className="h-2.5 rounded-full overflow-hidden flex gap-0.5 p-0.5" style={{ background: 'var(--input-bg)' }}>
              <div className="h-full rounded-l-full transition-all" style={{ width: `${safePct}%`, background: '#10B981' }} />
              <div className="h-full transition-all" style={{ width: `${nearPct}%`, background: '#F59E0B' }} />
              <div className="h-full rounded-r-full transition-all" style={{ width: `${expPct}%`, background: '#F43F5E' }} />
            </div>
            <div className="flex items-center justify-between text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              <span>{kpis.safe_batches} safe</span>
              <span>{kpis.near_expiry_batches} ≤ {thresholds.near_expiry_days}d</span>
              <span>{kpis.expired_batches} expired</span>
            </div>
          </div>
        </LiquidCard>

        {/* Expired tile */}
        <LiquidCard
          interactive
          onClick={() => navigate('/batches?expiry=expired')}
          className="col-span-6 sm:col-span-4 lg:col-span-2 p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--danger)' }}>
              Expired
            </span>
            <span className="w-8 h-8 rounded-2xl flex items-center justify-center" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
              <Box className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-3xl font-extrabold tabular-nums" style={{ color: 'var(--danger)' }}>
              {kpis.expired_batches}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              Remove from shelf
            </div>
          </div>
        </LiquidCard>

        {/* Near expiry tile */}
        <LiquidCard
          interactive
          onClick={() => navigate('/batches?expiry=near_expiry')}
          className="col-span-6 sm:col-span-4 lg:col-span-2 p-5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--warning)' }}>
              ≤ {thresholds.near_expiry_days} Days
            </span>
            <span className="w-8 h-8 rounded-2xl flex items-center justify-center" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
              <AlertTriangle className="w-4 h-4" />
            </span>
          </div>
          <div>
            <div className="text-3xl font-extrabold tabular-nums" style={{ color: 'var(--warning)' }}>
              {kpis.near_expiry_batches}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              Near expiry
            </div>
          </div>
        </LiquidCard>

        {/* Next FEFO spotlight + low stock stacked bento */}
        <div className="col-span-12 sm:col-span-4 lg:col-span-3 flex flex-col gap-4">
          <LiquidCard
            interactive
            onClick={() => navigate('/medicines?stock=low')}
            className="p-4 flex items-center justify-between gap-3 flex-1"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--warning)' }}>
                Low Stock
              </div>
              <div className="text-2xl font-extrabold tabular-nums mt-0.5">{kpis.low_stock_medicines}</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                At or below min
              </div>
            </div>
            <span className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
              <Layers className="w-5 h-5" />
            </span>
          </LiquidCard>

          <LiquidCard
            interactive
            onClick={() => navigate('/transactions?tab=dispense')}
            className="p-4 flex items-center justify-between gap-3 flex-1"
          >
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                Next FEFO Priority
              </div>
              <div className="text-sm font-bold truncate mt-0.5">
                {next_fefo ? next_fefo.medicine_name : 'All stocked'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {next_fefo ? `${next_fefo.batch_number} · ${next_fefo.days_to_expiry}d left` : 'No expiring batches'}
              </div>
            </div>
            <span className="w-9 h-9 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <PackageCheck className="w-4 h-4" />
            </span>
          </LiquidCard>
        </div>

        {/* Stock by category gradient bar chart */}
        <LiquidCard className="col-span-12 lg:col-span-8 p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight">Stock by category</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Click any category bar to filter medicines
              </p>
            </div>
            <span className="text-[11px] font-bold tracking-[0.14em] uppercase" style={{ color: 'var(--text-muted)' }}>
              Units
            </span>
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={stock_by_category}
                margin={{ top: 8, right: 8, left: -14, bottom: 0 }}
                onClick={(state) => {
                  const cat = state?.activeLabel;
                  if (cat) navigate(`/medicines?category=${encodeURIComponent(String(cat))}`);
                }}
              >
                <defs>
                  <linearGradient id="emeraldBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={isDark ? '#5EEAD4' : '#10B981'} />
                    <stop offset="100%" stopColor={isDark ? '#0D9488' : '#065F46'} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? 'rgba(255,255,255,0.08)' : 'rgba(6,78,59,0.08)'} />
                <XAxis
                  dataKey="category"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#9EC0B6' : '#5D7873', fontSize: 12 }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#9EC0B6' : '#5D7873', fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(52,211,153,0.08)' : 'rgba(16,185,129,0.08)', radius: 10 }}
                  contentStyle={{
                    borderRadius: 16,
                    border: isDark ? '1px solid rgba(255,255,255,0.18)' : '1px solid rgba(255,255,255,0.9)',
                    background: isDark ? 'rgba(12,28,25,0.92)' : 'rgba(255,255,255,0.94)',
                    backdropFilter: 'blur(16px)',
                    color: isDark ? '#EEFaf6' : '#0A1F1B',
                    boxShadow: '0 14px 30px -10px rgba(6,78,59,0.28)',
                  }}
                />
                <Bar
                  dataKey="quantity"
                  fill="url(#emeraldBarGrad)"
                  radius={[10, 10, 4, 4]}
                  maxBarSize={42}
                  style={{ cursor: 'pointer' }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </LiquidCard>

        {/* Expiry status donut with center readout */}
        <LiquidCard className="col-span-12 lg:col-span-4 p-6 flex flex-col justify-between">
          <div className="mb-2">
            <h2 className="text-base font-bold tracking-tight">Expiry status</h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Active tracked batch breakdown
            </p>
          </div>
          <div className="relative h-[196px] w-full flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={expiry_status}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="86%"
                  paddingAngle={4}
                  strokeWidth={0}
                >
                  {expiry_status.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: 14,
                    border: 'none',
                    background: isDark ? 'rgba(12,28,25,0.92)' : 'rgba(255,255,255,0.94)',
                    color: isDark ? '#EEFaf6' : '#0A1F1B',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-2xl font-extrabold tabular-nums">{kpis.total_batches}</span>
              <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                Batches
              </span>
            </div>
          </div>
          <div className="space-y-2 mt-2">
            {expiry_status.map((s) => (
              <div key={s.name} className="flex items-center justify-between text-xs font-medium">
                <span className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }} />
                  <span style={{ color: 'var(--text-secondary)' }}>{s.name}</span>
                </span>
                <span className="font-bold tabular-nums">{s.value}</span>
              </div>
            ))}
          </div>
        </LiquidCard>

        {/* FEFO Watchlist Bento Table */}
        <LiquidCard className="col-span-12 p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold tracking-tight">FEFO watchlist</h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Earliest expiring valid batches — dispense these first
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/alerts')}
              className="text-xs font-bold inline-flex items-center gap-1 hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              View all alerts
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[640px]">
              <thead>
                <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
                  <th className="py-2.5 pr-4">Medicine</th>
                  <th className="py-2.5 pr-4">Batch #</th>
                  <th className="py-2.5 pr-4">Category</th>
                  <th className="py-2.5 pr-4">Expiry Date</th>
                  <th className="py-2.5 pr-4 text-right">Qty Left</th>
                  <th className="py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
                {fefo_watchlist.map((b) => (
                  <tr key={b.id} className="transition-colors hover:bg-[var(--row-hover)]">
                    <td className="py-3 pr-4 font-semibold">
                      {b.medicine_name}{' '}
                      <span className="text-xs font-normal" style={{ color: 'var(--text-muted)' }}>
                        {b.strength}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {b.batch_number}
                    </td>
                    <td className="py-3 pr-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {b.category}
                    </td>
                    <td className="py-3 pr-4 text-xs tabular-nums">{b.expiry_date}</td>
                    <td className="py-3 pr-4 text-right font-semibold tabular-nums">{b.quantity_remaining}</td>
                    <td className="py-3 text-right">
                      <StatusBadge
                        tone={b.expiry_status === 'near_expiry' ? (b.is_critical ? 'danger' : 'warning') : 'safe'}
                        label={`${b.days_to_expiry}d left`}
                        dot
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </LiquidCard>
      </div>
    </div>
  );
}
