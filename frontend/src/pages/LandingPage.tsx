import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Box,
  CheckCircle2,
  FileText,
  Layers,
  Lock,
  PackageCheck,
  QrCode,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LiquidCard } from '../components/LiquidCard';
import { ModeToggle } from '../components/ModeToggle';
import { StatusBadge } from '../components/StatusBadge';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';

const fadeUp = {
  initial: { opacity: 0, y: 18 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.2 },
  transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] as const },
};

export function LandingPage() {
  const navigate = useNavigate();
  const { user, enterPreviewMode } = useAuth();

  const handleTryPreview = () => {
    enterPreviewMode('admin');
    navigate('/');
  };

  return (
    <div className="min-h-screen relative overflow-x-clip">
      {/* Ambient refractive emerald & aqua orbs */}
      <div className="liquid-canvas" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
        <div className="liquid-orb liquid-orb-3" />
      </div>

      {/* Floating Liquid Glass Header — Fullscreen width */}
      <header className="sticky top-0 z-30 w-full px-3 sm:px-6 lg:px-10 pt-3 pb-2">
        <div className="w-full px-3 sm:px-5 py-2 rounded-full liquid-topbar flex items-center justify-between gap-3">
          <Link to="/landing" className="shrink-0">
            <BrandLogo />
          </Link>

          <nav
            className="hidden md:flex items-center p-1 rounded-full gap-1 text-xs font-semibold border"
            style={{ background: 'var(--input-bg)', borderColor: 'var(--divider)' }}
          >
            {[
              ['#features', 'Features'],
              ['#workflow', 'How it works'],
              ['#preview', 'Live preview'],
              ['#security', 'Security'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="px-3.5 py-1.5 rounded-full transition-colors hover:bg-[var(--accent-soft)]"
                style={{ color: 'var(--text-secondary)' }}
              >
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <ModeToggle compact />
            {user ? (
              <button
                type="button"
                onClick={() => navigate('/')}
                className="liquid-btn-primary px-4 h-9 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
              >
                Open Dashboard
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden sm:inline-flex items-center px-4 h-9 rounded-full liquid-glass text-xs font-semibold hover:scale-[1.02] transition-transform"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="liquid-btn-primary px-4 h-9 rounded-full text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  Get started
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 pt-10 pb-20 space-y-20">
        {/* HERO */}
        <section className="text-center space-y-7 pt-4">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full liquid-glass text-xs font-semibold"
            style={{ color: 'var(--accent)' }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Medicine Expiry &amp; Stock Monitoring System
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.05 }}
            className="text-4xl sm:text-6xl font-extrabold tracking-tight leading-[1.08] max-w-4xl mx-auto"
          >
            Never lose a medicine batch to{' '}
            <span
              style={{
                background: 'linear-gradient(135deg, var(--accent) 0%, var(--accent-secondary) 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              expiry again.
            </span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.1 }}
            className="text-sm sm:text-base max-w-2xl mx-auto leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            MediStock brings live expiry tracking, automated FEFO dispensing, QR batch scanning, low-stock alerts, and instant PDF/CSV reports together in one fast, liquid-glass workspace.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.48, delay: 0.15 }}
            className="flex flex-wrap items-center justify-center gap-3 pt-1"
          >
            <Link
              to={user ? '/' : '/signup'}
              className="liquid-btn-primary px-6 py-3 rounded-full text-sm font-semibold inline-flex items-center gap-2"
            >
              {user ? 'Go to Dashboard' : 'Create free account'}
              <ArrowRight className="w-4 h-4" />
            </Link>
            {!isSupabaseConfigured ? (
              <button
                type="button"
                onClick={handleTryPreview}
                className="px-6 py-3 rounded-full liquid-glass text-sm font-semibold inline-flex items-center gap-2 hover:scale-[1.02] transition-transform"
              >
                Explore Live Preview
              </button>
            ) : (
              <Link
                to="/login"
                className="px-6 py-3 rounded-full liquid-glass text-sm font-semibold inline-flex items-center gap-2 hover:scale-[1.02] transition-transform"
              >
                Log in
              </Link>
            )}
          </motion.div>

          {/* Hero Floating Bento Mock Preview */}
          <motion.div
            id="preview"
            initial={{ opacity: 0, y: 26, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="pt-6 text-left"
          >
            <LiquidCard strong className="p-4 sm:p-6 space-y-4">
              {/* Mock window bar */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--divider)' }}>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
                  <span className="text-[11px] font-mono ml-2" style={{ color: 'var(--text-muted)' }}>
                    medistock.app / overview
                  </span>
                </div>
                <StatusBadge tone="safe" label="FEFO Engine Active" dot />
              </div>

              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-12 md:col-span-5 rounded-2xl liquid-subcard p-5 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Inventory Health
                    </span>
                    <StatusBadge tone="safe" label="69.6% Safe" dot />
                  </div>
                  <div>
                    <div className="text-3xl font-extrabold tabular-nums">9,482</div>
                    <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      valid units · 61 medicines · 92 batches
                    </div>
                  </div>
                  <div className="h-2.5 rounded-full overflow-hidden flex gap-0.5 p-0.5" style={{ background: 'var(--input-bg)' }}>
                    <div className="h-full rounded-l-full" style={{ width: '69.6%', background: '#10B981' }} />
                    <div className="h-full" style={{ width: '18.5%', background: '#F59E0B' }} />
                    <div className="h-full rounded-r-full" style={{ width: '11.9%', background: '#F43F5E' }} />
                  </div>
                </div>

                <div className="col-span-4 md:col-span-2 rounded-2xl liquid-subcard p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase" style={{ color: 'var(--danger)' }}>Expired</span>
                    <Box className="w-3.5 h-3.5" style={{ color: 'var(--danger)' }} />
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--danger)' }}>11</div>
                </div>

                <div className="col-span-4 md:col-span-2 rounded-2xl liquid-subcard p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase" style={{ color: 'var(--warning)' }}>≤ 90d</span>
                    <AlertTriangle className="w-3.5 h-3.5" style={{ color: 'var(--warning)' }} />
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--warning)' }}>17</div>
                </div>

                <div className="col-span-4 md:col-span-3 rounded-2xl liquid-subcard p-4 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase" style={{ color: 'var(--accent)' }}>Next FEFO</span>
                    <PackageCheck className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                  </div>
                  <div>
                    <div className="text-xs font-bold truncate">Amoxicillin 500mg</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Batch B-26-014 · 15d left</div>
                  </div>
                </div>

                <div className="col-span-12 rounded-2xl liquid-subcard p-4">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold">Stock distribution across 7 categories</span>
                    <span className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>UNITS</span>
                  </div>
                  <div className="grid grid-cols-7 gap-2 items-end h-24">
                    {[
                      ['Cardio', 96],
                      ['Antibiotic', 84],
                      ['Analgesic', 70],
                      ['Resp.', 66],
                      ['Vitamin', 58],
                      ['Diabetic', 48],
                      ['Gastro', 46],
                    ].map(([label, h]) => (
                      <div key={String(label)} className="flex flex-col items-center gap-1.5 h-full justify-end">
                        <div
                          className="w-full max-w-[44px] rounded-t-lg transition-all"
                          style={{
                            height: `${h}%`,
                            background: 'linear-gradient(180deg, var(--accent-secondary) 0%, var(--pill-active) 100%)',
                          }}
                        />
                        <span className="text-[10px] font-medium truncate max-w-full" style={{ color: 'var(--text-muted)' }}>
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </LiquidCard>
          </motion.div>
        </section>

        {/* TRUST / METRICS STRIP */}
        <motion.section {...fadeUp} className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ['61+', 'Medicines cataloged'],
            ['92', 'Batches tracked live'],
            ['FEFO', 'Automated allocation'],
            ['RLS', 'Row-level security'],
          ].map(([val, label]) => (
            <LiquidCard key={label} className="p-5 text-center">
              <div className="text-2xl sm:text-3xl font-extrabold tabular-nums" style={{ color: 'var(--accent)' }}>
                {val}
              </div>
              <div className="text-xs font-medium mt-1" style={{ color: 'var(--text-muted)' }}>
                {label}
              </div>
            </LiquidCard>
          ))}
        </motion.section>

        {/* BENTO FEATURES */}
        <section id="features" className="space-y-6">
          <motion.div {...fadeUp} className="text-center space-y-2 max-w-2xl mx-auto">
            <div className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: 'var(--accent)' }}>
              Built for Modern Pharmacies
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Every module you need, nothing in the way
            </h2>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <motion.div {...fadeUp} className="md:col-span-7">
              <LiquidCard className="p-6 h-full flex flex-col justify-between gap-5">
                <div className="space-y-2">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    <Layers className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold">Automatic FEFO Dispensing</h3>
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Preview exact multi-batch splits before confirming stock-out. Expired and quarantined batches are automatically skipped so unsafe medicine never leaves the shelf.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    ['Batch #1 · 15d left', '−40 units', 'safe'],
                    ['Batch #2 · 52d left', '−25 units', 'warning'],
                    ['Expired · −7d', 'Skipped', 'danger'],
                  ].map(([title, sub, tone]) => (
                    <div key={title} className="rounded-2xl p-3 border" style={{ background: 'var(--input-bg)', borderColor: 'var(--glass-border)' }}>
                      <div className="font-semibold truncate">{title}</div>
                      <div className="mt-1">
                        <StatusBadge tone={tone as 'safe' | 'warning' | 'danger'} label={sub} dot />
                      </div>
                    </div>
                  ))}
                </div>
              </LiquidCard>
            </motion.div>

            <motion.div {...fadeUp} className="md:col-span-5">
              <LiquidCard className="p-6 h-full flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    <QrCode className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold">Barcode &amp; QR Scanning</h3>
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Scan batch stickers directly from your browser camera, validate intake expiry dates on arrival, and print verified QR labels in one click.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--safe)' }}>
                  <CheckCircle2 className="w-4 h-4" />
                  Auto-flags expired arrivals for quarantine
                </div>
              </LiquidCard>
            </motion.div>

            <motion.div {...fadeUp} className="md:col-span-4">
              <LiquidCard className="p-6 h-full space-y-2.5">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}>
                  <Bell className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold">Smart Expiry &amp; Low-Stock Alerts</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Configurable near-expiry horizon (default 90 days), critical alerts, and simulated Email &amp; SMS dispatch logs built right in.
                </p>
              </LiquidCard>
            </motion.div>

            <motion.div {...fadeUp} className="md:col-span-4">
              <LiquidCard className="p-6 h-full space-y-2.5">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                  <FileText className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold">One-Click PDF &amp; CSV Reports</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Generate branded Expiry, Valuation, Low-Stock Reorder, FEFO Plan, and Transaction Ledger reports backed by FastAPI &amp; ReportLab.
                </p>
              </LiquidCard>
            </motion.div>

            <motion.div id="security" {...fadeUp} className="md:col-span-4">
              <LiquidCard className="p-6 h-full space-y-2.5">
                <div className="w-10 h-10 rounded-2xl flex items-center justify-center" style={{ background: 'var(--safe-soft)', color: 'var(--safe)' }}>
                  <Lock className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold">Supabase Auth &amp; RBAC</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Email/Password, Google OAuth, password recovery, and Admin vs. Staff roles enforced with PostgreSQL Row Level Security.
                </p>
              </LiquidCard>
            </motion.div>
          </div>
        </section>

        {/* WORKFLOW */}
        <section id="workflow" className="space-y-6">
          <motion.div {...fadeUp} className="text-center space-y-2 max-w-2xl mx-auto">
            <div className="text-[11px] font-bold tracking-[0.2em] uppercase" style={{ color: 'var(--accent)' }}>
              End-to-End Workflow
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              From intake to safe dispensing in 3 steps
            </h2>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              ['01', 'Receive & Validate', 'Enter or scan new stock batches. Dates are validated automatically; expired arrivals are quarantined and logged.'],
              ['02', 'Monitor & Alert', 'Track remaining days live against your configured threshold and review Email/SMS alerts before stock spoils.'],
              ['03', 'Dispense with FEFO', 'Allocate requests from earliest expiring valid stock first, updating the ledger and reorder alerts automatically.'],
            ].map(([step, title, body]) => (
              <motion.div key={step} {...fadeUp}>
                <LiquidCard className="p-6 h-full space-y-3">
                  <span className="inline-flex text-xs font-mono font-bold px-2.5 py-1 rounded-full" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
                    STEP {step}
                  </span>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {body}
                  </p>
                </LiquidCard>
              </motion.div>
            ))}
          </div>
        </section>

        {/* FINAL CTA */}
        <motion.section {...fadeUp}>
          <LiquidCard strong className="p-8 sm:p-12 text-center space-y-5">
            <div className="inline-flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--accent)' }}>
              <ShieldCheck className="w-4 h-4" />
              Ready for demos, pharmacies &amp; clinics
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight max-w-2xl mx-auto">
              Bring clarity to every shelf and every batch.
            </h2>
            <p className="text-xs sm:text-sm max-w-xl mx-auto" style={{ color: 'var(--text-secondary)' }}>
              Create your account or jump straight into the interactive sample preview with 61 medicines and 92 live batches.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <Link
                to="/signup"
                className="liquid-btn-primary px-6 py-3 rounded-full text-sm font-semibold inline-flex items-center gap-2"
              >
                Get started now
                <ArrowRight className="w-4 h-4" />
              </Link>
              {!isSupabaseConfigured && (
                <button
                  type="button"
                  onClick={handleTryPreview}
                  className="px-6 py-3 rounded-full liquid-glass text-sm font-semibold"
                >
                  Preview as Admin
                </button>
              )}
            </div>
          </LiquidCard>
        </motion.section>
      </main>

      {/* Footer */}
      <footer className="w-full px-4 sm:px-8 lg:px-12 xl:px-16 pb-10 pt-6 border-t flex flex-wrap items-center justify-between gap-4 text-xs" style={{ borderColor: 'var(--divider)', color: 'var(--text-muted)' }}>
        <BrandLogo compact />
        <span>MediStock · Medicine Expiry &amp; Stock Monitoring System</span>
        <div className="flex items-center gap-4">
          <Link to="/login" className="hover:underline">Log in</Link>
          <Link to="/signup" className="hover:underline">Sign up</Link>
        </div>
      </footer>
    </div>
  );
}
