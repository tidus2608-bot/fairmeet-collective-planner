import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export interface User {
  id: string;
  email: string | null;
  is_anonymous: boolean;
  user_metadata: { display_name: string };
}

interface AuthContext {
  user: User | null;
  loading: boolean;
  signUp: (email: string, password: string, name: string) => Promise<{ error: Error | null }>;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signInAsGuest: (name: string) => Promise<{ error: Error | null }>;
  signOut: () => Promise<void>;
  updateDisplayName: (name: string) => Promise<{ error: Error | null }>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<{ error: Error | null }>;
}

const AuthCtx = createContext<AuthContext | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const qc = useQueryClient();

  useEffect(() => {
    api<{ user: User | null }>('/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const run = useCallback(async (fn: () => Promise<{ user: User | null }>) => {
    try {
      const r = await fn();
      setUser(r.user);
      return { error: null };
    } catch (e) {
      return { error: e as Error };
    }
  }, []);

  const signUp = (email: string, password: string, name: string) =>
    run(() => api('/auth/signup', { body: { email, password, name } }));

  const signIn = (email: string, password: string) =>
    run(() => api('/auth/login', { body: { email, password } }));

  // Guests join without an account: the server creates a lightweight user with
  // just a display name and gives it a session cookie.
  const signInAsGuest = (name: string) => run(() => api('/auth/guest', { body: { name } }));

  const signOut = async () => {
    try {
      await api('/auth/logout', { body: {} });
    } finally {
      setUser(null);
      qc.clear();
    }
  };

  const updateDisplayName = (name: string) =>
    run(() => api('/auth/me', { method: 'PATCH', body: { display_name: name } }));

  const changePassword = async (currentPassword: string, newPassword: string) => {
    try {
      await api('/auth/password', { body: { current_password: currentPassword, new_password: newPassword } });
      return { error: null };
    } catch (e) {
      return { error: e as Error };
    }
  };

  return (
    <AuthCtx.Provider value={{ user, loading, signUp, signIn, signInAsGuest, signOut, updateDisplayName, changePassword }}>
      {children}
    </AuthCtx.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error('useAuth must be inside AuthProvider');
  return ctx;
}
