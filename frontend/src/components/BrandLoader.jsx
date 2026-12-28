import { createContext, useContext, useEffect, useLayoutEffect, useState } from 'react';
import { useAuth } from '../auth.jsx';
import { Logo } from './Logo.jsx';

const RequestLoadingContext = createContext(false);

export const useRequestLoading = () => useContext(RequestLoadingContext);

export function BrandLoader({ label = 'Loading your workspace' }) {
  return (
    <div className="brand-loader-page" role="status" aria-live="polite">
      <div className="brand-loader-content">
        <Logo />
        <span className="brand-loader-spinner" aria-hidden="true" />
        <p>{label}<span className="visually-hidden">…</span></p>
      </div>
    </div>
  );
}

export function RequestLoader({ children }) {
  const auth = useAuth();
  const [requestCount, setRequestCount] = useState(0);
  const [visible, setVisible] = useState(false);

  useLayoutEffect(() => {
    const start = () => setRequestCount((count) => count + 1);
    const finish = () => setRequestCount((count) => Math.max(0, count - 1));
    window.addEventListener('app:request-start', start);
    window.addEventListener('app:request-finish', finish);
    return () => {
      window.removeEventListener('app:request-start', start);
      window.removeEventListener('app:request-finish', finish);
    };
  }, []);

  useEffect(() => {
    if (auth.loading && !auth.user) {
      setVisible(false);
      return undefined;
    }
    if (!requestCount) {
      setVisible(false);
      return undefined;
    }

    const timeout = window.setTimeout(() => setVisible(true), 250);
    return () => window.clearTimeout(timeout);
  }, [auth.loading, auth.user, requestCount]);

  return (
    <RequestLoadingContext.Provider value={requestCount > 0}>
      {children}
      {visible && <BrandLoader label="Loading" />}
    </RequestLoadingContext.Provider>
  );
}
