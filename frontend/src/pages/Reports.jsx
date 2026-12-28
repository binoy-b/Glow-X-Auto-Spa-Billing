import { useEffect, useState } from 'react';
import { Download, Printer, IndianRupee, TrendingDown, TrendingUp, Receipt, Banknote, Smartphone, CreditCard, BarChart3, ReceiptText, Wallet, Wrench, CalendarDays, Package } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '../api';
import { Empty, Stat } from '../components/ui.jsx';
import { useSettings } from '../settings.jsx';
import { downloadCSV, fmtDate, fmtMonth, money, monthStr, todayStr } from '../utils';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Reports() {
  const { settings } = useSettings();
  const cur = settings.currency || '₹';
  const m = (n) => money(n, cur);

  const [tab, setTab] = useState('daily');
  const [date, setDate] = useState(todayStr());
  const [month, setMonth] = useState(monthStr());
  const [year, setYear] = useState(todayStr().slice(0, 4));
  const [result, setResult] = useState({ key: null, data: null });
  const [error, setError] = useState('');

  // Data is tagged with the request it belongs to, so a Daily report is never
  // rendered as a Monthly one while the new request is still loading.
  const key = tab === 'daily' ? `d:${date}` : tab === 'monthly' ? `m:${month}` : `y:${year}`;
  const data = result.key === key ? result.data : null;

  useEffect(() => {
    let alive = true;
    setError('');
    const p = tab === 'daily' ? api.daily(date) : tab === 'monthly' ? api.monthly(month) : api.yearly(year);
    p.then((d) => alive && setResult({ key, data: d })).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const label = tab === 'daily' ? fmtDate(date) : tab === 'monthly' ? fmtMonth(month) : `Year ${year}`;

  function exportCSV() {
    if (!data) return;
    const s = data.summary;
    const rows = [
      [`GlowX Auto Spa — ${tab} report`, label], [],
      ['Income', s.income], ['Service income', s.service_income], ['Accessory income', s.accessory_income],
      ['Expenses', s.expenses], ['Profit', s.profit], ['Bills', s.bills],
      ['Service bills', s.service_bills], ['Accessory bills', s.accessory_bills],
      ['Cash', s.payments?.cash], ['UPI', s.payments?.upi], ['Card', s.payments?.card], ['Pending', s.pending], [],
    ];
    if (tab === 'daily') {
      rows.push(['BILLS'], ['Bill no', 'Customer', 'Vehicle', 'Payment', 'Status', 'Total']);
      data.bills.forEach((b) => rows.push([b.bill_no, b.customer_name, b.vehicle_no, b.payment_method, b.status, b.total]));
      rows.push([], ['ACCESSORY BILLS'], ['Bill no', 'Customer', 'Payment', 'Status', 'Total']);
      data.accessoryBills.forEach((b) => rows.push([b.bill_no, b.customer_name, b.payment_method, b.status, b.total]));
      rows.push([], ['EXPENSES'], ['Title', 'Category', 'Amount']);
      data.expenses.forEach((e) => rows.push([e.title, e.category, e.amount]));
    } else if (tab === 'monthly') {
      rows.push(['Date', 'Bills', 'Service bills', 'Accessory bills', 'Income', 'Service income', 'Accessory income', 'Expenses', 'Profit']);
      data.daily.forEach((d) => rows.push([d.date, d.bills, d.service_bills, d.accessory_bills, d.income, d.service_income, d.accessory_income, d.expenses, d.profit]));
    } else {
      rows.push(['Month', 'Bills', 'Service bills', 'Accessory bills', 'Income', 'Service income', 'Accessory income', 'Expenses', 'Profit']);
      data.months.forEach((d) => rows.push([d.month, d.bills, d.service_bills, d.accessory_bills, d.income, d.service_income, d.accessory_income, d.expenses, d.profit]));
    }
    downloadCSV(`glowx_${tab}_report_${tab === 'daily' ? date : tab === 'monthly' ? month : year}.csv`, rows);
  }

  const s = data?.summary;
  const chartData = data
    ? tab === 'monthly'
      ? data.daily.map((d) => ({ ...d, label: d.date.slice(8) }))
      : tab === 'yearly'
        ? data.months.map((d) => ({ ...d, label: MONTHS[Number(d.month.slice(5)) - 1] }))
        : []
    : [];
  const hasChartActivity = chartData.some((row) => row.income || row.expenses || row.profit);
  const cats = data?.expenseCategories || [];
  const topItems = [
    ...(data?.topServices || []).map((item) => ({ ...item, type: 'Service' })),
    ...(data?.topAccessories || []).map((item) => ({ ...item, type: 'Accessory' })),
  ].sort((a, b) => b.revenue - a.revenue);

  return (
    <>
      <div className="page-head">
        <div><h1>Reports & Analytics</h1><p>Summary of income, expenses and profit — {label}</p></div>
        <div className="row">
          <div className="seg">
            {['daily', 'monthly', 'yearly'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t[0].toUpperCase() + t.slice(1)}</button>)}
          </div>
          {tab === 'daily' && <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 'auto' }} />}
          {tab === 'monthly' && <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} style={{ width: 'auto' }} />}
          {tab === 'yearly' && <input type="number" value={year} min="2020" max="2100" onChange={(e) => setYear(e.target.value)} style={{ width: 100 }} />}
          <button className="btn" onClick={exportCSV} disabled={!data}><Download size={16} /> CSV</button>
          <button className="btn primary" onClick={() => window.print()} disabled={!data}><Printer size={16} /> Print</button>
        </div>
      </div>

      {error && <div className="card card-pad">Error: {error}</div>}
      {!data && !error && <div className="card"><Empty icon={BarChart3} text="No report data to display" /></div>}

      {data && (
        <div id="report-area">
          <div className="grid g4 mb">
            <Stat icon={IndianRupee} tone="cyan" label="Income" value={m(s.income)} sub={`${s.bills} paid bills • avg ${m(s.avg_bill)}`} />
            <Stat icon={TrendingDown} tone="red" label="Expenses" value={m(s.expenses)} sub={`${s.expense_count} entries`} />
            <Stat icon={TrendingUp} tone={s.profit >= 0 ? 'green' : 'red'} label="Net profit" value={m(s.profit)}
              sub={s.income ? `${Math.round((s.profit / s.income) * 100)}% margin` : '—'} subClass={s.profit >= 0 ? 'pos' : 'neg'} />
            <Stat icon={Receipt} tone="amber" label="Pending" value={m(s.pending)} sub={`${s.pending_count} unpaid • discounts ${m(s.discounts)}`} />
          </div>

          <div className="grid g2 mb">
            <Stat icon={Wrench} tone="violet" label="Service income" value={m(s.service_income)} sub={`${s.service_bills} paid service bills`} />
            <Stat icon={Package} tone="green" label="Accessory income" value={m(s.accessory_income)} sub={`${s.accessory_bills} paid accessory bills`} />
          </div>

          <div className="grid g3 mb">
            <Stat icon={Banknote} tone="green" label="Cash collected" value={m(s.payments.cash)} />
            <Stat icon={Smartphone} tone="violet" label="UPI collected" value={m(s.payments.upi)} />
            <Stat icon={CreditCard} tone="cyan" label="Card collected" value={m(s.payments.card)} />
          </div>

          {tab !== 'daily' && (
            <div className="card mb">
              <div className="card-head">
                <h3>{tab === 'monthly' ? 'Daily' : 'Monthly'} income, expenses & profit</h3>
              </div>
              {hasChartActivity ? (
                <div style={{ height: 300, padding: '12px 12px 8px 0' }}>
                  <ResponsiveContainer>
                    {tab === 'monthly' ? (
                      <BarChart data={chartData} margin={{ left: 0, right: 12 }}>
                        <CartesianGrid vertical={false} stroke="#eef2f7" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#94a3b8" />
                        <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="#94a3b8" width={52} />
                        <Tooltip formatter={(v) => m(v)} contentStyle={{ borderRadius: 10, border: '1px solid #e5e9f0' }} cursor={{ fill: 'rgba(0,87,217,0.06)' }} />
                        <Legend />
                        <Bar dataKey="income" name="Income" fill="#0057d9" radius={[5, 5, 0, 0]} />
                        <Bar dataKey="expenses" name="Expenses" fill="#ef4444" radius={[5, 5, 0, 0]} />
                      </BarChart>
                    ) : (
                      <LineChart data={chartData} margin={{ left: 0, right: 12 }}>
                        <CartesianGrid vertical={false} stroke="#eef2f7" />
                        <XAxis dataKey="label" tickLine={false} axisLine={false} fontSize={11} stroke="#94a3b8" />
                        <YAxis tickLine={false} axisLine={false} fontSize={11} stroke="#94a3b8" width={52} />
                        <Tooltip formatter={(v) => m(v)} contentStyle={{ borderRadius: 10, border: '1px solid #e5e9f0' }} cursor={{ fill: 'rgba(0,87,217,0.06)' }} />
                        <Legend />
                        <Line type="monotone" dataKey="income" name="Income" stroke="#0057d9" strokeWidth={3} dot={{ r: 3 }} />
                        <Line type="monotone" dataKey="expenses" name="Expenses" stroke="#ef4444" strokeWidth={3} dot={{ r: 3 }} />
                        <Line type="monotone" dataKey="profit" name="Profit" stroke="#10b981" strokeWidth={3} dot={{ r: 3 }} />
                      </LineChart>
                    )}
                  </ResponsiveContainer>
                </div>
              ) : <Empty icon={BarChart3} text="No activity in this period" />}
            </div>
          )}

          <div className="grid g3 mb">
            <div className="card">
              <div className="card-head"><h3>Top services & accessories</h3></div>
              <div className="card-pad">
                {topItems.length === 0 ? <Empty icon={Wrench} text="No sales in this period" /> :
                  topItems.map((x, _i, arr) => (
                    <div className="bar-row" key={`${x.type}-${x.name}`}>
                      <b style={{ fontSize: 13 }}>{x.name} <span className="badge b-cyan" style={{ marginLeft: 5 }}>{x.type}</span> <span style={{ color: 'var(--muted)', fontWeight: 600 }}>×{x.qty}</span></b>
                      <b>{m(x.revenue)}</b>
                      <div className="bar"><i style={{ width: `${arr[0].revenue ? (x.revenue / arr[0].revenue) * 100 : 0}%`, background: x.type === 'Accessory' ? 'linear-gradient(90deg,#10b981,#6cd8fc)' : 'linear-gradient(90deg,#0057d9,#6cd8fc)' }} /></div>
                    </div>
                  ))}
              </div>
            </div>
            <div className="card">
              <div className="card-head"><h3>Expenses by category</h3></div>
              <div className="card-pad">
                {tab === 'yearly' ? <Empty icon={BarChart3} text="Open a monthly or daily report for category detail" /> :
                  cats.length === 0 ? <Empty icon={Wallet} text="No expenses in this period" /> :
                    cats.map((x) => (
                      <div className="bar-row" key={x.category}>
                        <b style={{ fontSize: 13 }}>{x.category} <span style={{ color: 'var(--muted)', fontWeight: 600 }}>({x.count})</span></b>
                        <b>{m(x.amount)}</b>
                        <div className="bar"><i style={{ width: `${(x.amount / cats[0].amount) * 100}%`, background: '#ef4444' }} /></div>
                      </div>
                    ))}
              </div>
            </div>
          </div>

          {tab === 'daily' && (
            <div className="grid g3">
              <div className="card">
                <div className="card-head"><h3>Bills ({data.bills.length})</h3></div>
                <div className="table-wrap" style={{ marginTop: 10 }}>
                  {data.bills.length === 0 ? <Empty icon={ReceiptText} text="No bills this day" /> : (
                    <table>
                      <thead><tr><th>Bill</th><th>Customer</th><th>Pay</th><th className="num">Total</th></tr></thead>
                      <tbody>{data.bills.map((b) => (
                        <tr key={b.id}><td className="mono">{b.bill_no.slice(-7)}</td><td>{b.customer_name || b.vehicle_no || 'Walk-in'}{b.status !== 'Paid' && <span className="badge b-amber" style={{ marginLeft: 6 }}>{b.status}</span>}</td><td>{b.payment_method}</td><td className="num"><b>{m(b.total)}</b></td></tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              </div>
              <div className="card">
                <div className="card-head"><h3>Accessory bills ({data.accessoryBills.length})</h3></div>
                <div className="table-wrap" style={{ marginTop: 10 }}>
                  {data.accessoryBills.length === 0 ? <Empty icon={ReceiptText} text="No accessory bills this day" /> : (
                    <table>
                      <thead><tr><th>Bill</th><th>Customer</th><th>Pay</th><th className="num">Total</th></tr></thead>
                      <tbody>{data.accessoryBills.map((bill) => (
                        <tr key={bill.id}><td className="mono">{bill.bill_no.slice(-7)}</td><td>{bill.customer_name}{bill.status !== 'Paid' && <span className="badge b-amber" style={{ marginLeft: 6 }}>{bill.status}</span>}</td><td>{bill.payment_method}</td><td className="num"><b>{m(bill.total)}</b></td></tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              </div>
              <div className="card">
                <div className="card-head"><h3>Expenses ({data.expenses.length})</h3></div>
                <div className="table-wrap" style={{ marginTop: 10 }}>
                  {data.expenses.length === 0 ? <Empty icon={Wallet} text="No expenses this day" /> : (
                    <table>
                      <thead><tr><th>Item</th><th>Category</th><th className="num">Amount</th></tr></thead>
                      <tbody>{data.expenses.map((e) => (
                        <tr key={e.id}><td>{e.title}</td><td>{e.category}</td><td className="num"><b>{m(e.amount)}</b></td></tr>
                      ))}</tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {tab === 'monthly' && (
            <div className="card">
              <div className="card-head"><h3>Day-by-day</h3></div>
              <div className="table-wrap" style={{ marginTop: 10 }}>
                {data.daily.some((d) => d.bills || d.income || d.expenses) ? (
                  <table>
                    <thead><tr><th>Date</th><th className="num">Bills</th><th className="num">Accessory bills</th><th className="num">Income</th><th className="num">Accessory income</th><th className="num">Expenses</th><th className="num">Profit</th></tr></thead>
                    <tbody>
                      {data.daily.filter((d) => d.bills || d.income || d.expenses).map((d) => (
                        <tr key={d.date}>
                          <td>{fmtDate(d.date)}</td><td className="num">{d.bills}</td><td className="num">{d.accessory_bills}</td><td className="num">{m(d.income)}</td><td className="num">{m(d.accessory_income)}</td><td className="num">{m(d.expenses)}</td>
                          <td className={'num ' + (d.profit >= 0 ? 'pos' : 'neg')}><b>{m(d.profit)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <Empty icon={CalendarDays} text="No activity this month" />}
              </div>
            </div>
          )}

          {tab === 'yearly' && (
            <div className="card">
              <div className="card-head"><h3>Month-by-month</h3></div>
              <div className="table-wrap" style={{ marginTop: 10 }}>
                {data.months.some((d) => d.bills || d.income || d.expenses) ? (
                  <table>
                    <thead><tr><th>Month</th><th className="num">Bills</th><th className="num">Accessory bills</th><th className="num">Income</th><th className="num">Accessory income</th><th className="num">Expenses</th><th className="num">Profit</th></tr></thead>
                    <tbody>
                      {data.months.map((d) => (
                        <tr key={d.month}>
                          <td>{fmtMonth(d.month)}</td><td className="num">{d.bills}</td><td className="num">{d.accessory_bills}</td><td className="num">{m(d.income)}</td><td className="num">{m(d.accessory_income)}</td><td className="num">{m(d.expenses)}</td>
                          <td className={'num ' + (d.profit >= 0 ? 'pos' : 'neg')}><b>{m(d.profit)}</b></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : <Empty icon={CalendarDays} text="No activity this year" />}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}
