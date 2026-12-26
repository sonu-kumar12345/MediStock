import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ShopProfile, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  accessToken: string | null;
  loading: boolean;
  isPreviewMode: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  updateShopProfile: (details: ShopProfile) => Promise<void>;
  enterPreviewMode: (role?: 'admin' | 'staff') => void;
  signOut: () => Promise<void>;
  resetSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const PREVIEW_KEY = 'medistock_preview_user';

function clearSupabaseStorageTokens() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('sb-') && k.endsWith('-auth-token'))
      .forEach((k) => localStorage.removeItem(k));
    localStorage.removeItem(PREVIEW_KEY);
  } catch {
    // ignore storage access issues
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  // Step 1: Track Supabase auth session synchronously inside onAuthStateChange.
  // Never await supabase.from(...) inside onAuthStateChange — doing so deadlocks
  // Supabase JS v2's exclusive navigator.locks auth lock.
  useEffect(() => {
    let active = true;

    if (!isSupabaseConfigured || !supabase) {
      const saved = localStorage.getItem(PREVIEW_KEY);
      if (saved) {
        try {
          setUser(JSON.parse(saved) as UserProfile);
          setIsPreviewMode(true);
        } catch {
          localStorage.removeItem(PREVIEW_KEY);
        }
      }
      setLoading(false);
      return;
    }

    const applySessionUser = (
      session: {
        access_token: string;
        user: { id: string; email?: string; user_metadata?: Record<string, unknown> };
      } | null
    ) => {
      if (!active) return;
      if (session?.user) {
        const email = session.user.email || '';
        const metaName =
          typeof session.user.user_metadata?.full_name === 'string'
            ? session.user.user_metadata.full_name
            : email.split('@')[0];
        setAccessToken(session.access_token);
        setSessionUserId(session.user.id);
        setUser((prev) =>
          prev && prev.id === session.user.id
            ? prev
            : {
                id: session.user.id,
                email,
                full_name: metaName,
                role: 'staff',
              }
        );
      } else {
        setAccessToken(null);
        setSessionUserId(null);
        setUser(null);
      }
    };

    // Fast safety timeout so loading screen can never hang indefinitely
    const safetyTimer = window.setTimeout(() => {
      if (active) setLoading(false);
    }, 2500);

    supabase.auth
      .getSession()
      .then(async ({ data, error }) => {
        if (!active) return;
        if (error) {
          // Stale/revoked refresh token — clean it out silently so user can sign in cleanly
          clearSupabaseStorageTokens();
          try {
            await supabase!.auth.signOut({ scope: 'local' });
          } catch {
            // ignore
          }
          applySessionUser(null);
          return;
        }
        applySessionUser(data.session);
      })
      .catch(() => {
        clearSupabaseStorageTokens();
        applySessionUser(null);
      })
      .finally(() => {
        window.clearTimeout(safetyTimer);
        if (active) setLoading(false);
      });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      // Strictly synchronous — no Supabase REST calls inside this callback!
      if (event === 'SIGNED_OUT') {
        applySessionUser(null);
      } else {
        applySessionUser(session);
      }
      if (active) setLoading(false);
    });

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      sub.subscription.unsubscribe();
    };
  }, []);

  // Step 2: Load authoritative profile (role, full_name, avatar_url) outside the auth lock.
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !sessionUserId) return;
    let active = true;

    const timer = window.setTimeout(async () => {
      try {
        const { data } = await supabase!
          .from('profiles')
          .select('id,full_name,email,role,avatar_url,color_mode,shop_name,shop_address,shop_phone,shop_gst,last_login_at')
          .eq('id', sessionUserId)
          .maybeSingle();

        if (active && data) {
          setUser(data as UserProfile);
        }
      } catch {
        // Keep base session user if profile fetch fails transiently
      }
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [sessionUserId]);

  const signInWithEmail = async (email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured yet. Use Preview Mode below to explore the UI.');
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signUpWithEmail = async (fullName: string, email: string, password: string) => {
    if (!supabase) throw new Error('Supabase is not configured yet. Use Preview Mode below to explore the UI.');
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName } },
    });
    if (error) throw error;
  };

  const signInWithGoogle = async () => {
    if (!supabase) throw new Error('Connect Supabase & enable Google provider to use OAuth sign-in.');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
  };

  const sendPasswordReset = async (email: string) => {
    if (!supabase) throw new Error('Connect Supabase to send password reset emails.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) throw error;
  };

  const updateShopProfile = async (details: ShopProfile) => {
    const clean: ShopProfile = {
      shop_name: details.shop_name.trim(),
      shop_address: details.shop_address.trim(),
      shop_phone: details.shop_phone.trim(),
      shop_gst: details.shop_gst.trim(),
    };

    if (isPreviewMode || !supabase || !user) {
      setUser((prev) => {
        if (!prev) return prev;
        const next = { ...prev, ...clean };
        if (isPreviewMode) localStorage.setItem(PREVIEW_KEY, JSON.stringify(next));
        return next;
      });
      return;
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(clean)
      .eq('id', user.id)
      .select('id,full_name,email,role,avatar_url,color_mode,shop_name,shop_address,shop_phone,shop_gst,last_login_at')
      .single();
    if (error) throw new Error(error.message);
    if (data) setUser(data as UserProfile);
  };

  const enterPreviewMode = (role: 'admin' | 'staff' = 'admin') => {
    const previewUser: UserProfile = {
      id: 'preview-user',
      full_name: role === 'admin' ? 'Sonu Kumar Yadav' : 'Pharmacy Staff',
      email: role === 'admin' ? 'admin@medistock.local' : 'staff@medistock.local',
      role,
    };
    localStorage.setItem(PREVIEW_KEY, JSON.stringify(previewUser));
    setIsPreviewMode(true);
    setUser(previewUser);
  };

  const resetSession = () => {
    clearSupabaseStorageTokens();
    setIsPreviewMode(false);
    setUser(null);
    setSessionUserId(null);
    setAccessToken(null);
    setLoading(false);
  };

  const signOut = async () => {
    try {
      if (!isPreviewMode && supabase) {
        // Use local scope first so expired/revoked remote sessions never cause 403 logout loops
        await supabase.auth.signOut({ scope: 'local' });
      }
    } catch {
      // Always finish clearing client session even if server returned 403 session_not_found
    } finally {
      resetSession();
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        accessToken,
        loading,
        isPreviewMode,
        signInWithEmail,
        signUpWithEmail,
        signInWithGoogle,
        sendPasswordReset,
        updateShopProfile,
        enterPreviewMode,
        signOut,
        resetSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
