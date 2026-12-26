import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from './api';

const Ctx = createContext({ settings: {}, reload: () => {} });
export const useSettings = () => useContext(Ctx);

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState({ currency: '₹', business_name: 'Glow X Auto Spa' });
  const reload = useCallback(() => api.settings().then(setSettings).catch(() => {}), []);
  useEffect(() => { reload(); }, [reload]);
  return <Ctx.Provider value={{ settings, setSettings, reload }}>{children}</Ctx.Provider>;
}
