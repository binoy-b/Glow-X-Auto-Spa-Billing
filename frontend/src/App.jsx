import { useState, useEffect, useCallback } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { LayoutDashboard, ReceiptText, FilePlus2, Wallet, BarChart3, Sparkles, Settings as Cog, Menu, Wrench, Users as UsersIcon, LogOut, MessageSquareText, CalendarCheck2, ChevronRight, CircleDollarSign, SlidersHorizontal, Package, ShoppingCart, Tags } from 'lucide-react';
import Dashboard from './pages/Dashboard.jsx';
import NewBill from './pages/NewBill.jsx';
import Bills from './pages/Bills.jsx';
import Expenses from './pages/Expenses.jsx';
import Reports from './pages/Reports.jsx';
import Services from './pages/Services.jsx';
import SettingsPage from './pages/SettingsPage.jsx';
import Users from './pages/Users.jsx';
import Enquiries from './pages/Enquiries.jsx';
import Bookings from './pages/Bookings.jsx';
import Accessories from './pages/Accessories.jsx';
import AccessoryBilling from './pages/AccessoryBilling.jsx';
import AccessoryBills from './pages/AccessoryBills.jsx';
import Login from './pages/Login.jsx';
import Invoice from './components/Invoice.jsx';
import { Logo } from './components/Logo.jsx';
import { useAuth, AuthProvider } from './auth.jsx';
import { SettingsProvider } from './settings.jsx';
import { PrintCtx } from './printContext.js';
import { BrandLoader, RequestLoader } from './components/BrandLoader.jsx';

const navSections = [
  {
    id: 'finance',
    label: 'Billing & Finance',
    icon: CircleDollarSign,
    items: [
      { to: '/new-bill', label: 'New Bill', icon: FilePlus2 },
      { to: '/bills', label: 'Bills', icon: ReceiptText },
      { to: '/expenses', label: 'Expenses', icon: Wallet },
    ],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    icon: Tags,
    items: [
      { to: '/accessory-billing', label: 'Accessory Billing', icon: ShoppingCart },
      { to: '/accessory-bills', label: 'Accessory Bills', icon: ReceiptText },
      { to: '/accessories', label: 'Inventory', icon: Package, adminOnly: true },
    ],
  },
  {
    id: 'customers',
    label: 'Customers',
    icon: UsersIcon,
    items: [
      { to: '/enquiries', label: 'Enquiries', icon: MessageSquareText },
      { to: '/bookings', label: 'Bookings', icon: CalendarCheck2 },
    ],
  },
];

export default function App() {
  return <AuthProvider><RequestLoader><AppRouter /></RequestLoader></AuthProvider>;
}

function AppRouter() {
  const auth = useAuth();
  const location = useLocation();

  if (auth.loading && !auth.user) return <BrandLoader />;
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
  const sections = [
    {
      ...navSections[0],
      items: isAdmin
        ? [...navSections[0].items, { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 }]
        : navSections[0].items,
    },
    {
      ...navSections[1],
      items: navSections[1].items.filter((item) => !item.adminOnly || isAdmin),
    },
    navSections[2],
    ...(isAdmin ? [{
      id: 'setup',
      label: 'Setup',
      icon: SlidersHorizontal,
      items: [
        { to: '/services', label: 'Services & Prices', icon: Wrench },
        { to: '/settings', label: 'Settings', icon: Cog },
        { to: '/users', label: 'Users', icon: UsersIcon },
      ],
    }] : []),
  ];
  const activeSection = sections.find((section) => section.items.some((item) => item.to === loc.pathname))?.id;
  const [expandedSection, setExpandedSection] = useState(activeSection);

  useEffect(() => {
    setOpen(false);
    if (activeSection) setExpandedSection(activeSection);
  }, [loc.pathname]);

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
            <span className="brand-sub">Auto Spa Management</span>
            <div className="sidebar-tagline"><Sparkles size={10} style={{ verticalAlign: -2 }} /> Make every vehicle glow.</div>
          </div>
          <nav className="nav">
            {isAdmin && (
              <NavLink to="/" end className={({ isActive }) => (isActive ? 'active' : '')}>
                <LayoutDashboard size={19} /> Dashboard
              </NavLink>
            )}
            {sections.map((section) => {
              const SectionIcon = section.icon;
              const expanded = expandedSection === section.id;
              return (
                <div className="nav-section" key={section.id}>
                  <button
                    type="button"
                    className={'nav-group-toggle' + (activeSection === section.id ? ' active' : '')}
                    aria-expanded={expanded}
                    aria-controls={`nav-${section.id}`}
                    onClick={() => setExpandedSection(expanded ? null : section.id)}
                  >
                    <SectionIcon size={19} />
                    <span>{section.label}</span>
                    <ChevronRight className="nav-chevron" size={16} />
                  </button>
                  {expanded && (
                    <div className="nav-submenu" id={`nav-${section.id}`}>
                      {section.items.map((item) => (
                        <NavLink key={item.to} to={item.to} className={({ isActive }) => (isActive ? 'active' : '')}>
                          <item.icon size={17} /> {item.label}
                        </NavLink>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>
          <div className="sidebar-foot">
            <div className="user-identity">{user.email}<br /><span>{isAdmin ? 'Admin' : 'Staff'}</span></div>
            <button className="btn sm" onClick={signOut}><LogOut size={14} /> Sign out</button>
            {logoutError && <p className="auth-error">{logoutError}</p>}
          </div>
        </aside>

        <main className="main">
          <button className="btn menu-btn mb" onClick={() => setOpen(!open)}><Menu size={18} /> Menu</button>
          <Routes>
            <Route path="/" element={isAdmin ? <Dashboard /> : <Navigate to="/new-bill" replace />} />
            <Route path="/new-bill" element={<NewBill />} />
            <Route path="/bills" element={<Bills />} />
            <Route path="/enquiries" element={<Enquiries />} />
            <Route path="/bookings" element={<Bookings />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/accessory-billing" element={<AccessoryBilling />} />
            <Route path="/accessory-bills" element={<AccessoryBills />} />
            <Route path="/accessories" element={isAdmin ? <Accessories /> : <Navigate to="/accessory-billing" replace />} />
            <Route path="/reports" element={isAdmin ? <Reports /> : <Navigate to="/new-bill" replace />} />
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
