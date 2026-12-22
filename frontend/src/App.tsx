import React, { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { useAuth } from './contexts/AuthContext';
import { AlertsPage } from './pages/AlertsPage';
import { AuthPage } from './pages/AuthPage';
import { BatchesPage } from './pages/BatchesPage';
import { BillingPage } from './pages/BillingPage';
import { DashboardPage } from './pages/DashboardPage';
import { LandingPage } from './pages/LandingPage';
import { MedicinesPage } from './pages/MedicinesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { TransactionsPage } from './pages/TransactionsPage';

function LoadingScreen() {
  const { resetSession } = useAuth();
  const [showRecovery, setShowRecovery] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setShowRecovery(true), 2500);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
      <div className="liquid-canvas" aria-hidden="true">
        <div className="liquid-orb liquid-orb-1" />
        <div className="liquid-orb liquid-orb-2" />
      </div>
      <div className="liquid-glass-strong px-6 py-4 rounded-full text-sm font-semibold inline-flex items-center gap-2.5">
        <Loader2 className="w-4 h-4 animate-spin" style={{ color: 'var(--accent)' }} />
        Loading MediStock...
      </div>
      {showRecovery && (
        <button
          type="button"
          onClick={() => {
            resetSession();
            window.location.assign('/login');
          }}
          className="text-xs font-semibold underline hover:opacity-80"
          style={{ color: 'var(--accent)' }}
        >
          Taking too long? Reset session &amp; sign in
        </button>
      )}
    </div>
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingScreen />;
  if (!user) return <Navigate to="/login" replace />;
  return <AppShell>{children}</AppShell>;
}

export function App() {
  const { user, loading } = useAuth();
  return (
    <Routes>
      <Route path="/landing" element={<LandingPage />} />
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage initialMode="login" />} />
      <Route path="/signup" element={user ? <Navigate to="/" replace /> : <AuthPage initialMode="signup" />} />
      <Route
        path="/"
        element={
          loading ? (
            <LoadingScreen />
          ) : user ? (
            <ProtectedRoute><DashboardPage /></ProtectedRoute>
          ) : (
            <LandingPage />
          )
        }
      />
      <Route path="/billing" element={<ProtectedRoute><BillingPage /></ProtectedRoute>} />
      <Route path="/medicines" element={<ProtectedRoute><MedicinesPage /></ProtectedRoute>} />
      <Route path="/batches" element={<ProtectedRoute><BatchesPage /></ProtectedRoute>} />
      <Route path="/transactions" element={<ProtectedRoute><TransactionsPage /></ProtectedRoute>} />
      <Route path="/alerts" element={<ProtectedRoute><AlertsPage /></ProtectedRoute>} />
      <Route path="/reports" element={<ProtectedRoute><ReportsPage /></ProtectedRoute>} />
      <Route path="/suppliers" element={<ProtectedRoute><SuppliersPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
export default App;
