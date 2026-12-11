import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type SessionUser } from './api';
import { useI18n } from './i18n';

type AuthValue = {
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setUser: (user: SessionUser | null) => void;
  can: (permission: string) => boolean;
};

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const { setLanguage, setTheme } = useI18n();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    try {
      const me = await api<SessionUser>('/api/v1/auth/me');
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
  }, []);

  useEffect(() => {
    if (!user) return;
    setLanguage(user.language);
    setTheme(user.theme);
  }, [user, setLanguage, setTheme]);

  return (
    <AuthContext.Provider value={{ user, loading, refresh, setUser, can: (permission) => !!user?.permissions.includes(permission) }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('auth missing');
  return value;
}
