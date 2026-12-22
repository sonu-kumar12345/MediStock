import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  Bell,
  FileText,
  Layers,
  LayoutDashboard,
  Moon,
  Pill,
  Receipt,
  Search,
  Settings,
  Sun,
  Truck,
} from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import type { Medicine } from '../types';

export function CommandPalette({
  open,
  onClose,
  medicines,
}: {
  open: boolean;
  onClose: () => void;
  medicines: Medicine[];
}) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { resolvedMode, toggleMode } = useTheme();

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const actions = useMemo(
    () => [
      { label: 'Overview Dashboard', hint: 'Page', icon: LayoutDashboard, run: () => navigate('/') },
      { label: 'POS Billing & Invoices', hint: 'Barcode Billing', icon: Receipt, run: () => navigate('/billing') },
      { label: 'Medicines Catalog', hint: 'Page', icon: Pill, run: () => navigate('/medicines') },
      { label: 'Batches & Scanner', hint: 'Page', icon: Layers, run: () => navigate('/batches') },
      { label: 'Stock In / FEFO Dispense', hint: 'Page', icon: ArrowLeftRight, run: () => navigate('/transactions') },
      { label: 'Alerts & Email/SMS Log', hint: 'Page', icon: Bell, run: () => navigate('/alerts') },
      { label: 'PDF & CSV Reports', hint: 'Page', icon: FileText, run: () => navigate('/reports') },
      { label: 'Suppliers Directory', hint: 'Page', icon: Truck, run: () => navigate('/suppliers') },
      { label: 'Settings & Admin', hint: 'Page', icon: Settings, run: () => navigate('/settings') },
      {
        label: `Switch to ${resolvedMode === 'dark' ? 'Light' : 'Dark'} Mode`,
        hint: 'Appearance',
        icon: resolvedMode === 'dark' ? Sun : Moon,
        run: () => toggleMode(),
      },
    ],
    [navigate, resolvedMode, toggleMode]
  );

  const q = query.trim().toLowerCase();
  const filteredActions = q ? actions.filter((a) => a.label.toLowerCase().includes(q)) : actions;
  const filteredMeds = q
    ? medicines
        .filter((m) => m.generic_name.toLowerCase().includes(q) || m.brand_name.toLowerCase().includes(q) || (m.barcode || '').includes(q))
        .slice(0, 6)
    : [];

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[14vh] p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={onClose}
          />
          <motion.div
            initial={{ opacity: 0, y: -12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="relative w-full max-w-xl rounded-3xl liquid-glass-strong overflow-hidden"
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b" style={{ borderColor: 'var(--divider)' }}>
              <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to page, medicine, barcode, or action..."
                className="flex-1 bg-transparent outline-none text-sm"
                style={{ color: 'var(--text-primary)' }}
              />
              <kbd className="text-[11px] font-mono px-2 py-0.5 rounded-md" style={{ background: 'var(--accent-soft)', color: 'var(--text-muted)' }}>
                ESC
              </kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredMeds.length > 0 && (
                <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Medicines
                </div>
              )}
              {filteredMeds.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    navigate(`/medicines?search=${encodeURIComponent(m.generic_name)}`);
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-left text-sm transition-colors hover:bg-[var(--row-hover)]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Pill className="w-4 h-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{m.generic_name}</div>
                      <div className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        {m.brand_name} · {m.category}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {m.valid_quantity} units
                  </span>
                </button>
              ))}

              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Quick Navigation &amp; Actions
              </div>
              {filteredActions.map((a) => {
                const Icon = a.icon;
                return (
                  <button
                    key={a.label}
                    type="button"
                    onClick={() => {
                      a.run();
                      onClose();
                    }}
                    className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl text-left text-sm transition-colors hover:bg-[var(--row-hover)]"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                      <span className="font-medium">{a.label}</span>
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {a.hint}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
