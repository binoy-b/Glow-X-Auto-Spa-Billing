import { useState, useEffect, useCallback } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { LayoutDashboard, ReceiptText, FilePlus2, Wallet, BarChart3, Sparkles, Settings as Cog, Menu, Wrench, Users as UsersIcon, LogOut } from 'lucide-react';
import Dashboard from './pages/Dashboard.jsx';
import NewBill from './pages/NewBill.jsx';
import Bills from './pages/Bills.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import Services from './pages/Services.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import Users from './pages/Users.jsx';
import Login from './pages/Login.jsx';
import Invoice from './components/Invoice.jsx';
import { Logo } from './components/Logo.jsx';
import { useAuth, AuthProvider } from './auth.jsx';
import { SettingsProvider } from './settings.jsx';
import { PrintCtx } from './printContext.js';

const staffNav = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/new-bill', label: 'New Bill', icon: FilePlus2 },
  { to: '/bills', label: 'Bills', icon: ReceiptText },
  { sep: 'Money' },
  { to: '/expenses', label: 'Expenses', icon: Wallet },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
];

export default function App() {
  return <AuthProvider><AppRouter /></AuthProvider>;
}

function AppRouter() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.loading) return <div className="auth-page"><div className="auth-message">Checking sign-in…</div></div>;
  if (auth.loadError) {
    return (
      <div className="auth-page">
        <div className="auth-message">
          <p>Could not check your sign-in: {auth.loadError}</p>
          <button className="btn primary" onClick={auth.refresh}>Try again</button>
        </div>
      </div>
    );
  }
  if (location.pathname === '/login') {
    return auth.user ? <Navigate to="/" replace /> : <Login />;
  }
  if (!auth.user) return <Navigate to="/login" replace />;

  return <SettingsProvider><BillingApp user={auth.user} /></SettingsProvider>;
}

function BillingApp({ user }) {
  const [open, setOpen] = useState(false);
  const [printing, setPrinting] = useState(null);
  const [logoutError, setLogoutError] = useState('');
  const loc = useLocation();
  const { logout } = useAuth();
  const isAdmin = user.role === 'admin';
  const nav = isAdmin
    ? [...staffNav, { sep: 'Setup' }, { to: '/services', label: 'Services & Prices', icon: Wrench }, { to: '/settings', label: 'Settings', icon: Cog }, { to: '/users', label: 'Users', icon: UsersIcon }]
    : staffNav;

  useEffect(() => setOpen(false), [loc.pathname]);

  const printBill = useCallback((bill, receipt = false) => setPrinting({ bill, receipt }), []);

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

  async function signOut() {
    setLogoutError('');
    try {
      await logout();
    } catch (error) {
      setLogoutError(error.message);
    }
  }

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
          <div className="sidebar-foot">
            <div className="user-identity">{user.email}<br /><span>{isAdmin ? 'Admin' : 'Staff'}</span></div>
            <button className="btn sm" onClick={signOut}><LogOut size={14} /> Sign out</button>
            {logoutError && <p className="auth-error">{logoutError}</p>}
            <div className="sidebar-tagline"><Sparkles size={13} style={{ verticalAlign: -2 }} /> Make every vehicle glow.</div>
          </div>
        </aside>

        <main className="main">
          <button className="btn menu-btn mb" onClick={() => setOpen(!open)}><Menu size={18} /> Menu</button>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/new-bill" element={<NewBill />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/services" element={isAdmin ? <Services /> : <Navigate to="/" replace />} />
            <Route path="/settings" element={isAdmin ? <SettingsPage /> : <Navigate to="/" replace />} />
            <Route path="/users" element={isAdmin ? <Users /> : <Navigate to="/" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
      </div>

      <div className={'print-root' + (printing?.receipt ? ' receipt-mode' : '')}>
        {printing && <Invoice bill={printing.bill} receipt={printing.receipt} />}
      </div>
    </PrintCtx.Provider>
  );
}
