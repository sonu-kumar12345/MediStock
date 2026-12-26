import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { motion } from 'framer-motion';
import {
  Bell,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';
import { BrandLogo } from './BrandLogo';
import { CommandPalette } from './CommandPalette';
import { ModeToggle } from './ModeToggle';
import { StatusBadge } from './StatusBadge';

const NAV_ITEMS = [
  { to: '/', label: 'Overview' },
  { to: '/billing', label: 'Billing' },
  { to: '/medicines', label: 'Medicines' },
  { to: '/batches', label: 'Batches' },
  { to: '/transactions', label: 'Stock In/Out' },
  { to: '/alerts', label: 'Alerts' },
  { to: '/reports', label: 'Reports' },
  { to: '/suppliers', label: 'Suppliers' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, accessToken, isPreviewMode, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const { data: dash } = useQuery({
    queryKey: ['dashboard', isPreviewMode],
    queryFn: () => api.getDashboard(),
    staleTime: 15_000,
  });

  const { data: meds = [] } = useQuery({
    queryKey: ['medicines-palette', isPreviewMode],
    queryFn: () => api.getMedicines(),
    staleTime: 30_000,
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openAlerts = dash?.kpis.open_alerts ?? 0;

  return (
    <div className="min-h-screen relative">
      {/* Ambient refractive emerald & aqua orbs */}
      <div className="liquid-canvas" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
        <div className="liquid-orb liquid-orb-3" />
      </div>

      {/* Floating Top Pill Navigation Bar */}
      <header className="sticky top-0 z-30 w-full px-3 sm:px-6 lg:px-8 pt-3 pb-2 no-print">
        <div className="w-full px-3 sm:px-5 py-2 rounded-full liquid-topbar flex items-center justify-between gap-2 sm:gap-3">
          <Link to="/" className="shrink-0">
            <BrandLogo name={user?.shop_name} />
          </Link>

          {/* Center floating liquid pill nav (Desktop) */}
          <nav
            className="hidden lg:flex items-center p-1 rounded-full gap-0.5 border"
            style={{ background: 'var(--input-bg)', borderColor: 'var(--divider)' }}
            aria-label="Primary"
          >
            {NAV_ITEMS.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="relative px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap"
                  style={{
                    color: active ? 'var(--pill-active-fg)' : 'var(--text-secondary)',
                  }}
                >
                  {active && (
                    <motion.span
                      layoutId="liquid-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full z-0"
                      style={{
                        background: 'var(--pill-active)',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.35), 0 6px 14px -6px rgba(5,150,105,0.5)',
                      }}
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right actions */}
          <div className="flex items-center gap-2 shrink-0">
            {isPreviewMode && (
              <span className="hidden xl:inline-flex">
                <StatusBadge tone="accent" label="Preview Mode" dot />
              </span>
            )}

            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 h-9 rounded-full liquid-glass text-xs font-medium hover:scale-[1.02] transition-transform"
              style={{ color: 'var(--text-muted)' }}
              title="Command palette (Ctrl+K)"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Search</span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 rounded" style={{ background: 'var(--accent-soft)' }}>
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => navigate('/alerts')}
              className="relative w-9 h-9 rounded-full liquid-glass flex items-center justify-center hover:scale-105 transition-transform"
              title="Alerts"
            >
              <Bell className="w-4 h-4" />
              {openAlerts > 0 && (
                <span
                  className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center"
                  style={{ background: '#F43F5E', color: '#fff' }}
                >
                  {openAlerts > 99 ? '99+' : openAlerts}
                </span>
              )}
            </button>

            <ModeToggle compact />

            <button
              type="button"
              onClick={() => navigate('/medicines?add=1')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 h-9 rounded-full text-xs font-semibold liquid-btn-primary"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>

            {/* User profile dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="w-9 h-9 rounded-full liquid-glass flex items-center justify-center text-xs font-bold hover:scale-105 transition-transform"
                style={{ color: 'var(--accent)' }}
                title={user?.full_name || 'Account'}
              >
                {(user?.full_name || 'U').slice(0, 1).toUpperCase()}
              </button>
              {profileOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setProfileOpen(false)} />
                  <div className="absolute right-0 mt-2 w-60 rounded-3xl liquid-glass-strong p-3 z-50 space-y-2">
                    <div className="px-2 py-1.5 border-b" style={{ borderColor: 'var(--divider)' }}>
                      <div className="text-sm font-bold truncate">{user?.full_name}</div>
                      <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        {user?.email}
                      </div>
                      <div className="mt-1.5">
                        <StatusBadge tone={user?.role === 'admin' ? 'accent' : 'neutral'} label={user?.role === 'admin' ? 'Administrator' : 'Pharmacy Staff'} />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/settings');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl text-xs font-semibold hover:bg-[var(--row-hover)]"
                    >
                      <Settings className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      Settings &amp; Appearance
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setProfileOpen(false);
                        await signOut();
                        navigate('/login');
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-2xl text-xs font-semibold hover:bg-[var(--danger-soft)]"
                      style={{ color: 'var(--danger)' }}
                    >
                      <LogOut className="w-4 h-4" />
                      Sign out
                    </button>
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden w-9 h-9 rounded-full liquid-glass flex items-center justify-center"
              aria-label="Toggle menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation sheet */}
        {mobileMenuOpen && (
          <div className="lg:hidden mt-2 w-full rounded-3xl liquid-glass-strong p-3 grid grid-cols-2 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active =
                item.to === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-center"
                  style={
                    active
                      ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  {item.label}
                </Link>
              );
            })}
            <Link
              to="/settings"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3.5 py-2.5 rounded-2xl text-xs font-semibold text-center"
              style={
                location.pathname.startsWith('/settings')
                  ? { background: 'var(--pill-active)', color: 'var(--pill-active-fg)' }
                  : { color: 'var(--text-secondary)' }
              }
            >
              Settings
            </Link>
          </div>
        )}
      </header>

      {/* Main Content — Fluid Fullscreen */}
      <main className="w-full px-3 sm:px-6 lg:px-8 pt-3 pb-12">
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        >
          {children}
        </motion.div>
      </main>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} medicines={meds} />
    </div>
  );
}
