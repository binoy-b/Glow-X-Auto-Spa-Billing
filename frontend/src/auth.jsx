import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.auth.me();
      setUser(result.user);
    } catch (error) {
      if (error.status === 401) setUser(null);
      else setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const onExpired = () => {
      setUser(null);
      setLoadError('');
      setLoading(false);
    };
    window.addEventListener('auth:expired', onExpired);
    api.auth.me()
      .then((result) => { if (active) setUser(result.user); })
      .catch((error) => {
        if (!active) return;
        if (error.status !== 401) setLoadError(error.message);
      })
      .finally(() => { if (active) setLoading(false); });
    return () => {
      active = false;
      window.removeEventListener('auth:expired', onExpired);
    };
  }, []);

  const login = async (email, password) => {
    const result = await api.auth.login(email, password);
    setUser(result.user);
    setLoadError('');
    return result.user;
  };

  const logout = async () => {
    await api.auth.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, loadError, refresh, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth must be used within AuthProvider');
  return auth;
}
