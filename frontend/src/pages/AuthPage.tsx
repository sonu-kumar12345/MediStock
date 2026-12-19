import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, Mail, ShieldCheck, Sparkles, User } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { LiquidCard } from '../components/LiquidCard';
import { ModeToggle } from '../components/ModeToggle';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';

type Mode = 'login' | 'signup' | 'forgot';

export function AuthPage({ initialMode = 'login' }: { initialMode?: Mode }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const navigate = useNavigate();
  const { signInWithEmail, signUpWithEmail, signInWithGoogle, sendPasswordReset, enterPreviewMode } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
        navigate('/');
      } else if (mode === 'signup') {
        await signUpWithEmail(fullName, email, password);
        setNotice('Account created! Check your email to confirm (or sign in if confirmation is disabled).');
        setMode('login');
      } else {
        await sendPasswordReset(email);
        setNotice('Password reset link sent to your email.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-4 sm:p-6">
      <div className="liquid-canvas" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
        <div className="liquid-orb liquid-orb-3" />
      </div>

      {/* Top corner mode switch */}
      <div className="fixed top-4 right-4 z-20">
        <ModeToggle compact />
      </div>

      <div className="w-full max-w-[1440px] grid grid-cols-1 lg:grid-cols-[1.12fr_0.88fr] gap-6 items-stretch">
        {/* Left showcase glass panel (desktop) */}
        <LiquidCard strong className="hidden lg:flex flex-col justify-between p-9">
          <Link to="/landing" className="w-fit"><BrandLogo /></Link>
          <div className="space-y-6 my-8">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
              <Sparkles className="w-3.5 h-3.5" />
              FEFO-Powered Pharmacy Intelligence
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight leading-[1.12]">
              Zero expired stock.
              <br />
              <span style={{ color: 'var(--accent)' }}>Total clarity</span> on every batch.
            </h1>
            <p className="text-sm leading-relaxed max-w-md" style={{ color: 'var(--text-secondary)' }}>
              Track medicines, scan batch QR codes, automate First-Expiry-First-Out dispensing, and receive real-time expiry &amp; low-stock alerts — all inside a fluid liquid-glass workspace.
            </p>
            <div className="grid grid-cols-3 gap-3 pt-2">
              {[
                ['61', 'Medicines tracked'],
                ['92', 'Active batches'],
                ['90d', 'Alert horizon'],
              ].map(([num, label]) => (
                <div key={label} className="rounded-2xl p-3.5 border" style={{ background: 'var(--input-bg)', borderColor: 'var(--glass-border)' }}>
                  <div className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent)' }}>
                    {num}
                  </div>
                  <div className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {label}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <ShieldCheck className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            Secured with Supabase Auth &amp; Role-Based Access Control
          </div>
        </LiquidCard>

        {/* Right Auth card */}
        <LiquidCard strong className="p-7 sm:p-9 flex flex-col justify-center">
          <div className="lg:hidden mb-6 flex justify-center">
            <Link to="/landing"><BrandLogo /></Link>
          </div>

          <div className="text-center mb-6">
            <h2 className="text-2xl font-extrabold tracking-tight">
              {mode === 'login' ? 'Welcome back' : mode === 'signup' ? 'Create account' : 'Reset password'}
            </h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              {mode === 'login'
                ? 'Log in to your MediStock workspace'
                : mode === 'signup'
                  ? 'Start monitoring pharmacy stock & expiry dates'
                  : 'We will email you a secure password reset link'}
            </p>
          </div>

          {mode !== 'forgot' && (
            <>
              <button
                type="button"
                onClick={async () => {
                  setError('');
                  try {
                    await signInWithGoogle();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'Google sign-in failed.');
                  }
                }}
                className="w-full py-2.5 px-4 rounded-2xl liquid-input text-sm font-semibold flex items-center justify-center gap-2.5 hover:opacity-90 transition-opacity"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
                Continue with Google
              </button>

              <div className="flex items-center gap-3 my-4">
                <div className="h-px flex-1" style={{ background: 'var(--divider)' }} />
                <span className="text-[10px] font-bold tracking-widest" style={{ color: 'var(--text-muted)' }}>
                  OR
                </span>
                <div className="h-px flex-1" style={{ background: 'var(--divider)' }} />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'signup' && (
              <div>
                <label className="block text-xs font-semibold mb-1.5">Full name</label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                  <input
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Dr. / Pharmacist name"
                    className="liquid-input w-full rounded-2xl pl-10 pr-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="liquid-input w-full rounded-2xl pl-10 pr-4 py-2.5 text-sm"
                />
              </div>
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold">Password</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setNotice('');
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                  <input
                    required
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="liquid-input w-full rounded-2xl pl-10 pr-4 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="text-xs rounded-2xl px-3.5 py-2.5 font-medium" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
                {error}
              </div>
            )}
            {notice && (
              <div className="text-xs rounded-2xl px-3.5 py-2.5 font-medium" style={{ background: 'var(--safe-soft)', color: 'var(--safe)' }}>
                {notice}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="liquid-btn-primary w-full py-2.5 rounded-2xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {busy
                ? 'Please wait...'
                : mode === 'login'
                  ? 'Log in'
                  : mode === 'signup'
                    ? 'Create account'
                    : 'Send reset link'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="text-center text-xs mt-5" style={{ color: 'var(--text-muted)' }}>
            {mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button type="button" onClick={() => setMode('signup')} className="font-bold hover:underline" style={{ color: 'var(--accent)' }}>
                  Create one
                </button>
              </>
            ) : (
              <button type="button" onClick={() => setMode('login')} className="font-bold hover:underline" style={{ color: 'var(--accent)' }}>
                Back to login
              </button>
            )}
          </div>

          {!isSupabaseConfigured && (
            <div className="mt-6 pt-5 border-t space-y-2.5" style={{ borderColor: 'var(--divider)' }}>
              <div className="text-[11px] font-semibold text-center" style={{ color: 'var(--text-muted)' }}>
                Supabase not connected yet — explore live sample data:
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    enterPreviewMode('admin');
                    navigate('/');
                  }}
                  className="py-2 rounded-2xl text-xs font-semibold border transition-colors hover:opacity-85"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent)', borderColor: 'var(--glass-border)' }}
                >
                  Preview as Admin
                </button>
                <button
                  type="button"
                  onClick={() => {
                    enterPreviewMode('staff');
                    navigate('/');
                  }}
                  className="py-2 rounded-2xl text-xs font-semibold border transition-colors hover:opacity-85"
                  style={{ background: 'var(--input-bg)', color: 'var(--text-secondary)', borderColor: 'var(--glass-border)' }}
                >
                  Preview as Staff
                </button>
              </div>
            </div>
          )}
        </LiquidCard>
      </div>
    </div>
  );
}
