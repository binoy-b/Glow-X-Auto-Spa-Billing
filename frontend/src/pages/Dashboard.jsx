import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IndianRupee, TrendingDown, TrendingUp, Clock, FilePlus2, Wallet, LayoutDashboard, ReceiptText, Wrench } from 'lucide-react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import { Stat, StatusBadge, Empty } from '../components/ui.jsx';
import { useSettings } from '../settings.jsx';
import { addDays, fmtDate, monthStr, money, todayStr } from '../utils';

export default function Dashboard() {
  const { settings } = useSettings();
  const cur = settings.currency || '₹';
  const m = (n) => money(n, cur);
  const [today, setToday] = useState(null);
  const [month, setMonth] = useState(null);
  const [trend, setTrend] = useState([]);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = todayStr();
    Promise.all([
      api.summary({ from: t, to: t }),
      api.monthly(monthStr()),
      api.range({ from: addDays(t, -13), to: t }),
      api.bills({ from: t, to: t }),
      api.accessorySales({ from: t, to: t }),
    ])
      .then(([s, mo, r, bills, accessoryBills]) => {
        setToday(s);
        setMonth(mo);
        setTrend(r.daily.map((d) => ({ ...d, label: d.date.slice(8) + '/' + d.date.slice(5, 7) })));
        setRecent([
          ...bills.map((bill) => ({ ...bill, bill_type: 'service' })),
          ...accessoryBills.map((bill) => ({ ...bill, bill_type: 'accessory' })),
        ].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 8));
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="card card-pad">Could not reach the server: {error}. Is the backend running on port 5000?</div>;
  if (!today || !month) return <div className="card"><Empty icon={LayoutDashboard} text="No dashboard data to display" /></div>;
  const ms = month.summary;
  const hasTrendData = trend.some((day) => day.income || day.expenses);
  const topItems = [
    ...(month.topServices || []).map((item) => ({ ...item, type: 'Service' })),
    ...(month.topAccessories || []).map((item) => ({ ...item, type: 'Accessory' })),
  ].sort((a, b) => b.revenue - a.revenue).slice(0, 6);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Good day 👋</h1>
          <p>{fmtDate(todayStr())} — here's how {settings.business_name} is doing.</p>
        </div>
        <div className="row">
          <Link to="/expenses" className="btn"><Wallet size={16} /> Add expense</Link>
          <Link to="/new-bill" className="btn primary"><FilePlus2 size={16} /> New bill</Link>
        </div>
      </div>

      <div className="grid g4 mb">
        <Stat icon={IndianRupee} tone="cyan" label="Today's income" value={m(today.income)} sub={`${today.bills} bills • avg ${m(today.avg_bill)}`} />
        <Stat icon={TrendingDown} tone="red" label="Today's expenses" value={m(today.expenses)} sub={`${today.expense_count} entries`} />
        <Stat icon={TrendingUp} tone={today.profit >= 0 ? 'green' : 'red'} label="Today's profit" value={m(today.profit)}
          sub={today.profit >= 0 ? 'Net positive' : 'Net negative'} subClass={today.profit >= 0 ? 'pos' : 'neg'} />
        <Stat icon={Clock} tone="amber" label="Pending payments" value={m(today.pending)} sub={`${today.pending_count} unpaid bills today`} />
      </div>

      <div className="grid g3 mb">
        <Stat icon={IndianRupee} tone="violet" label="This month income" value={m(ms.income)} sub={`${ms.bills} bills`} />
        <Stat icon={Wallet} tone="red" label="This month expenses" value={m(ms.expenses)} sub={`${ms.expense_count} entries`} />
        <Stat icon={TrendingUp} tone={ms.profit >= 0 ? 'green' : 'red'} label="This month profit" value={m(ms.profit)}
          sub={ms.income ? `${Math.round((ms.profit / ms.income) * 100)}% margin` : '—'} subClass={ms.profit >= 0 ? 'pos' : 'neg'} />
      </div>

      <div className="grid g2 mb">
        <Stat icon={ReceiptText} tone="green" label="Today's accessory sales" value={m(today.accessory_income)} sub={`${today.accessory_bills} paid accessory bills`} />
        <Stat icon={ReceiptText} tone="violet" label="This month's accessory sales" value={m(ms.accessory_income)} sub={`${ms.accessory_bills} paid accessory bills`} />
      </div>

      <div className="grid g-main mb">
        <div className="card">
          <div className="card-head">
            <h3>Income vs expenses — last 14 days</h3>
            <div className="legend"><span><i style={{ background: '#0057d9' }} />Income</span><span><i style={{ background: '#ef4444' }} />Expenses</span></div>
          </div>
          <div style={{ height: 290, padding: '12px 12px 8px 0' }}>
            {hasTrendData ? (
              <ResponsiveContainer>
                <AreaChart data={trend} margin={{ left: 0, right: 12, top: 10 }}>
                  <defs>
                    <linearGradient id="gi" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0057d9" stopOpacity={0.4} /><stop offset="100%" stopColor="#0057d9" stopOpacity={0} /></linearGradient>
                    <linearGradient id="ge" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#ef4444" stopOpacity={0.3} /><stop offset="100%" stopColor="#ef4444" stopOpacity={0} /></linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="#eef2f7" />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#94a3b8" />
                  <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="#94a3b8" width={50} />
                  <Tooltip formatter={(v) => m(v)} contentStyle={{ borderRadius: 10, border: '1px solid #e5e9f0' }} />
                  <Area type="monotone" dataKey="income" name="Income" stroke="#0057d9" strokeWidth={2.5} fill="url(#gi)" />
                  <Area type="monotone" dataKey="expenses" name="Expenses" stroke="#ef4444" strokeWidth={2.5} fill="url(#ge)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : <Empty icon={TrendingUp} text="No income or expense activity in this period" />}
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3>Top services & accessories this month</h3></div>
          <div className="card-pad">
            {topItems.length === 0 ? <Empty icon={Wrench} text="No sales yet this month" /> :
              topItems.map((item, index) => (
                <div className="bar-row" key={`${item.type}-${item.name}`}>
                  <b style={{ fontSize: 13 }}>{item.name} <span className="badge b-cyan" style={{ marginLeft: 5 }}>{item.type}</span> <span style={{ color: 'var(--muted)', fontWeight: 600 }}>×{item.qty}</span></b>
                  <b>{m(item.revenue)}</b>
                  <div className="bar"><i style={{ width: `${topItems[0].revenue ? (item.revenue / topItems[0].revenue) * 100 : 0}%`, background: item.type === 'Accessory' ? 'linear-gradient(90deg,#10b981,#6cd8fc)' : 'linear-gradient(90deg,#0057d9,#6cd8fc)' }} /></div>
                </div>
              ))}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Today's bills</h3>
          <div className="row"><Link to="/bills" className="btn sm">Service bills</Link><Link to="/accessory-bills" className="btn sm">Accessory bills</Link></div>
        </div>
        <div className="table-wrap" style={{ marginTop: 12 }}>
          {recent.length === 0 ? <Empty icon={ReceiptText} text="No bills yet today. Create the first one!" /> : (
            <table>
              <thead><tr><th>Type</th><th>Bill</th><th>Customer</th><th>Vehicle</th><th>Payment</th><th>Status</th><th className="num">Total</th></tr></thead>
              <tbody>
                {recent.map((b) => (
                  <tr key={b.id}>
                    <td><span className={'badge ' + (b.bill_type === 'accessory' ? 'b-green' : 'b-cyan')}>{b.bill_type === 'accessory' ? 'Accessory' : 'Service'}</span></td>
                    <td className="mono">{b.bill_no}</td>
                    <td>{b.customer_name || 'Walk-in'}</td>
                    <td>{b.vehicle_no || '—'}</td>
                    <td>{b.payment_method}</td>
                    <td><StatusBadge status={b.status} /></td>
                    <td className="num"><b>{m(b.total)}</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
