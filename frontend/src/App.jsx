import { useState, useEffect, useCallback } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { LayoutDashboard, ReceiptText, FilePlus2, Wallet, BarChart3, Sparkles, Settings as Cog, Menu, Wrench } from 'lucide-react';
import Dashboard from './pages/Dashboard.jsx';
import NewBill from './pages/NewBill.jsx';
import Bills from './pages/Bills.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import Services from './pages/Services.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import Invoice from './components/Invoice.jsx';
import { Logo } from './components/Logo.jsx';
import { useSettings } from './settings.jsx';
import { PrintCtx } from './printContext.js';


const nav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/new-bill', label: 'New Bill', icon: FilePlus2 },
  { to: '/bills', label: 'Bills', icon: ReceiptText },
  { sep: 'Money' },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
  { sep: 'Setup' },
  { to: '/services', label: 'Services & Prices', icon: Wrench },
  { to: '/settings', label: 'Settings', icon: Cog },
];

export default function App() {
  const [open, setOpen] = useState(false);
  const [printing, setPrinting] = useState(null); // { bill, receipt }
  const loc = useLocation();
  const { settings } = useSettings();

  useEffect(() => setOpen(false), [loc.pathname]);

  const printBill = useCallback((bill, receipt = false) => setPrinting({ bill, receipt }), []);

  // Print after the invoice has rendered into the hidden print root
  useEffect(() => {
    if (!printing) return;
    document.body.classList.add('printing-invoice');
    const t = setTimeout(() => {
      window.print();
      document.body.classList.remove('printing-invoice');
      setPrinting(null);
    }, 150);
    return () => clearTimeout(t);
  }, [printing]);

  return (
    <PrintCtx.Provider value={printBill}>
      <div className="app">
        <aside className={'sidebar' + (open ? ' open' : '')}>
          <div className="brand">
            <Logo />
            <span className="brand-sub">Billing & Accounts</span>
          </div>
          <nav className="nav">
            {nav.map((n, i) =>
              n.sep ? (
                <div key={i} className="sep">{n.sep}</div>
              ) : (
                <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'active' : '')}>
                  <n.icon size={19} /> {n.label}
                </NavLink>
              ),
            )}
          </nav>
          <div className="sidebar-foot"><Sparkles size={13} style={{ verticalAlign: -2 }} /> Make every vehicle glow.</div>
        </aside>

        <main className="main">
          <button className="btn menu-btn mb" onClick={() => setOpen(!open)}><Menu size={18} /> Menu</button>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/new-bill" element={<NewBill />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/services" element={<Services />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Routes>
        </main>
      </div>

      <div className={'print-root' + (printing?.receipt ? ' receipt-mode' : '')}>
        {printing && <Invoice bill={printing.bill} receipt={printing.receipt} />}
      </div>
    </PrintCtx.Provider>
  );
}
