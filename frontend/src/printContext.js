import { createContext, useContext } from 'react';
export const PrintCtx = createContext(() => {});
export const usePrint = () => useContext(PrintCtx);
