import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, SlidersHorizontal, Store, SunMoon } from 'lucide-react';
import { LiquidCard } from '../components/LiquidCard';
import { ModeToggle } from '../components/ModeToggle';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { createApi } from '../lib/api';

export function SettingsPage() {
  const { user, accessToken, isPreviewMode, updateShopProfile } = useAuth();
  const toast = useToast();
  const isAdmin = user?.role === 'admin';
  const qc = useQueryClient();
  const api = createApi(accessToken, isPreviewMode, user?.full_name);

  const [shopForm, setShopForm] = useState({
    shop_name: user?.shop_name || '',
    shop_phone: user?.shop_phone || '',
    shop_address: user?.shop_address || '',
    shop_gst: user?.shop_gst || '',
  });
  const [savingShop, setSavingShop] = useState(false);

  useEffect(() => {
    setShopForm({
      shop_name: user?.shop_name || '',
      shop_phone: user?.shop_phone || '',
      shop_address: user?.shop_address || '',
      shop_gst: user?.shop_gst || '',
    });
  }, [user?.shop_name, user?.shop_phone, user?.shop_address, user?.shop_gst]);

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingShop(true);
    try {
      await updateShopProfile(shopForm);
      toast(
        shopForm.shop_name.trim()
          ? `Shop name saved: "${shopForm.shop_name.trim()}" will appear on all bills & prints!`
          : 'Shop profile updated.',
        'safe'
      );
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to save shop details.', 'danger');
    } finally {
      setSavingShop(false);
    }
  };

  const { data: settings } = useQuery({
    queryKey: ['settings', isPreviewMode],
    queryFn: () => api.getSettings(),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users', isPreviewMode],
    queryFn: () => api.getUsers(),
    enabled: isAdmin,
  });

  const [form, setForm] = useState({
    near_expiry_days: 90,
    critical_expiry_days: 30,
    email_alerts_enabled: true,
    sms_alerts_enabled: true,
    alert_email_recipient: 'pharmacy-alerts@medistock.local',
    alert_sms_recipient: '+91-90000-00000',
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (settings) {
      setForm({
        near_expiry_days: settings.near_expiry_days,
        critical_expiry_days: settings.critical_expiry_days,
        email_alerts_enabled: settings.email_alerts_enabled,
        sms_alerts_enabled: settings.sms_alerts_enabled,
        alert_email_recipient: settings.alert_email_recipient,
        alert_sms_recipient: settings.alert_sms_recipient,
      });
    }
  }, [settings]);

  const saveMut = useMutation({
    mutationFn: () => api.updateSettings(form),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['settings'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      qc.invalidateQueries({ queryKey: ['batches'] });
      setSavedMsg('Alert thresholds updated across MediStock.');
    },
  });

  const roleMut = useMutation({
    mutationFn: ({ id, role }: { id: string; role: 'admin' | 'staff' }) => api.updateUserRole(id, role),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['users'] }),
  });

  return (
    <div className="space-y-4">
      <div className="px-1">
        <div className="text-[11px] font-bold tracking-[0.18em] uppercase" style={{ color: 'var(--accent)' }}>
          Preferences &amp; Governance
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight mt-0.5">Settings</h1>
      </div>

      {/* Personal Shop / Pharmacy Profile (all owners) */}
      <LiquidCard strong className="p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <Store className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-bold">My Shop / Pharmacy Name</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Your personal shop name automatically appears in the top bar, printed bills, PDF invoices, and QR stickers.
              </p>
            </div>
          </div>
          {shopForm.shop_name.trim() && (
            <StatusBadge tone="safe" label={`Printing as: ${shopForm.shop_name.trim()}`} dot />
          )}
        </div>

        <form onSubmit={handleSaveShop} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-semibold block mb-1">Shop / Pharmacy Name *</label>
              <input
                required
                value={shopForm.shop_name}
                onChange={(e) => setShopForm({ ...shopForm, shop_name: e.target.value })}
                placeholder="e.g. Sri Sai Medicals"
                className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Shop Phone Number</label>
              <input
                value={shopForm.shop_phone}
                onChange={(e) => setShopForm({ ...shopForm, shop_phone: e.target.value })}
                placeholder="e.g. +91-98480-00000"
                className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Shop Address</label>
              <input
                value={shopForm.shop_address}
                onChange={(e) => setShopForm({ ...shopForm, shop_address: e.target.value })}
                placeholder="e.g. Main Road, Hyderabad"
                className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">GST / Drug License No. (optional)</label>
              <input
                value={shopForm.shop_gst}
                onChange={(e) => setShopForm({ ...shopForm, shop_gst: e.target.value })}
                placeholder="e.g. 36ABCDE1234F1Z5"
                className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={savingShop}
            className="liquid-btn-primary px-6 py-2.5 rounded-full text-xs font-semibold disabled:opacity-60"
          >
            {savingShop ? 'Saving...' : 'Save Shop Details'}
          </button>
        </form>
      </LiquidCard>

      {/* Appearance card (all users) */}
      <LiquidCard className="p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
            <SunMoon className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-base font-bold">Appearance</h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Switch between Light, Dark, and System mode. Locked to the Emerald &amp; Aqua Liquid Glass theme.
            </p>
          </div>
        </div>
        <ModeToggle />
      </LiquidCard>

      {isAdmin ? (
        <>
          <LiquidCard className="p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <SlidersHorizontal className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-base font-bold">Expiry &amp; Alert Thresholds (Admin)</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold block mb-1">Near-Expiry Threshold (days)</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={form.near_expiry_days}
                  onChange={(e) => setForm({ ...form, near_expiry_days: Number(e.target.value) })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Critical Expiry Threshold (days)</label>
                <input
                  type="number"
                  min={1}
                  max={form.near_expiry_days}
                  value={form.critical_expiry_days}
                  onChange={(e) => setForm({ ...form, critical_expiry_days: Number(e.target.value) })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Simulated Email Recipient</label>
                <input
                  value={form.alert_email_recipient}
                  onChange={(e) => setForm({ ...form, alert_email_recipient: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Simulated SMS Recipient</label>
                <input
                  value={form.alert_sms_recipient}
                  onChange={(e) => setForm({ ...form, alert_sms_recipient: e.target.value })}
                  className="liquid-input w-full rounded-2xl px-3.5 py-2.5 text-sm"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-6 text-xs font-semibold">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.email_alerts_enabled}
                  onChange={(e) => setForm({ ...form, email_alerts_enabled: e.target.checked })}
                />
                Enable simulated Email alert log
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.sms_alerts_enabled}
                  onChange={(e) => setForm({ ...form, sms_alerts_enabled: e.target.checked })}
                />
                Enable simulated SMS alert log
              </label>
            </div>
            {savedMsg && (
              <div className="text-xs rounded-2xl px-3.5 py-2 font-semibold" style={{ background: 'var(--safe-soft)', color: 'var(--safe)' }}>
                {savedMsg}
              </div>
            )}
            <button
              type="button"
              onClick={() => saveMut.mutate()}
              className="liquid-btn-primary px-6 py-2.5 rounded-full text-xs font-semibold"
            >
              Save Settings
            </button>
          </LiquidCard>

          <LiquidCard className="p-6 overflow-x-auto">
            <div className="flex items-center gap-2.5 mb-4">
              <Shield className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              <h2 className="text-base font-bold">User Access &amp; Roles (Admin)</h2>
            </div>
            <table className="w-full text-sm min-w-[560px]">
              <thead>
                <tr className="text-left text-[11px] font-bold uppercase tracking-wider border-b" style={{ color: 'var(--text-muted)', borderColor: 'var(--divider)' }}>
                  <th className="py-2 pr-4">User</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2 text-right">Change Role</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--divider)' }}>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4 font-semibold">{u.full_name}</td>
                    <td className="py-3 pr-4 text-xs" style={{ color: 'var(--text-muted)' }}>{u.email}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge tone={u.role === 'admin' ? 'accent' : 'neutral'} label={u.role} />
                    </td>
                    <td className="py-3 text-right">
                      <select
                        value={u.role}
                        onChange={(e) => roleMut.mutate({ id: u.id, role: e.target.value as 'admin' | 'staff' })}
                        className="liquid-input rounded-full px-3 py-1 text-xs font-semibold"
                      >
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </LiquidCard>
        </>
      ) : (
        <LiquidCard className="p-6 text-xs" style={{ color: 'var(--text-muted)' }}>
          Alert threshold settings and user role management are restricted to Administrators.
        </LiquidCard>
      )}
    </div>
  );
}
