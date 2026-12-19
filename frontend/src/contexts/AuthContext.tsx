import React, { createContext, useContext, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  accessToken: string | null;
  loading: boolean;
  isPreviewMode: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  enterPreviewMode: (role?: 'admin' | 'staff') => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const PREVIEW_KEY = 'medistock_preview_user';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPreviewMode, setIsPreviewMode] = useState(false);

  const loadSupabaseProfile = async (userId: string, email: string, fallbackName?: string) => {
    if (!supabase) return null;
    const { data } = await supabase
      .from('profiles')
      .select('id,full_name,email,role,avatar_url,color_mode,last_login_at')
      .eq('id', userId)
      .maybeSingle();

    if (data) return data as UserProfile;
    return {
      id: userId,
      email,
      full_name: fallbackName || email.split('@')[0],
      role: 'staff' as const,
    };
  };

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

    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const session = data.session;
      if (session?.user) {
        setAccessToken(session.access_token);
        const profile = await loadSupabaseProfile(
          session.user.id,
          session.user.email || '',
          session.user.user_metadata?.full_name
        );
        if (active) setUser(profile);
      }
      if (active) setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return;
      if (session?.user) {
        setAccessToken(session.access_token);
        const profile = await loadSupabaseProfile(
          session.user.id,
          session.user.email || '',
          session.user.user_metadata?.full_name
        );
        if (active) setUser(profile);
      } else {
        setAccessToken(null);
        setUser(null);
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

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

  const signOut = async () => {
    if (isPreviewMode) {
      localStorage.removeItem(PREVIEW_KEY);
      setIsPreviewMode(false);
      setUser(null);
      return;
    }
    if (supabase) await supabase.auth.signOut();
    setUser(null);
    setAccessToken(null);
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
        enterPreviewMode,
        signOut,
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
