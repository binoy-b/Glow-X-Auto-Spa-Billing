import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Pencil, Plus, Trash2, Wallet, TrendingDown, CalendarDays } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { api } from '../api';
import { ConfirmDialog, Empty, FieldError, Modal, Stat, Toast, useToast } from '../components/ui.jsx';
import { useSettings } from '../settings.jsx';
import { useAuth } from '../auth.jsx';
import { EXPENSE_CATEGORIES, PAYMENT_METHODS, downloadCSV, fmtDate, money, monthStr, todayStr } from '../utils';

const COLORS = ['#0057d9', '#ef4444', '#f59e0b', '#8b5cf6', '#10b981', '#ec4899', '#6cd8fc', '#84cc16', '#f97316', '#64748b'];
const blank = () => ({ title: '', category: 'Supplies', amount: '', payment_method: 'Cash', notes: '', expense_date: todayStr() });

export default function Expenses() {
  const { settings } = useSettings();
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const m = (n) => money(n, settings.currency || '₹');
  const [toast, showToast] = useToast();

  const [month, setMonth] = useState(monthStr());
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null); // form object (with optional id)
  const [fieldErrors, setFieldErrors] = useState({});
  const [confirmExpense, setConfirmExpense] = useState(null);

  const range = useMemo(() => {
    const [y, mo] = month.split('-').map(Number);
    return { from: `${month}-01`, to: `${month}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}` };
  }, [month]);

  const load = useCallback(
    () => api.expenses({ ...range, category: cat, q }).then(setRows).catch((e) => showToast(e.message, true)),
    [range, cat, q, showToast],
  );
  useEffect(() => { load(); }, [load]);

  const total = rows.reduce((s, r) => s + r.amount, 0);
  const todayTotal = rows.filter((r) => r.expense_date === todayStr()).reduce((s, r) => s + r.amount, 0);
  const byCat = useMemo(() => {
    const map = {};
    rows.forEach((r) => (map[r.category] = (map[r.category] || 0) + r.amount));
    return Object.entries(map).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [rows]);

  async function save() {
    const errors = {};
    if (!edit.title.trim()) errors.title = 'Expense title is required';
    if (!edit.amount) errors.amount = 'Amount is required';
    else if (!(Number(edit.amount) > 0)) errors.amount = 'Amount must be greater than zero';
    if (!edit.expense_date) errors.expense_date = 'Expense date is required';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    try {
      const body = { ...edit, amount: Number(edit.amount) };
      if (edit.id) await api.updateExpense(edit.id, body); else await api.addExpense(body);
      setEdit(null); setFieldErrors({}); load(); showToast(edit.id ? 'Expense updated' : 'Expense added');
    } catch (e) { showToast(e.message, true); }
  }
  async function remove(r) {
    try {
      await api.deleteExpense(r.id);
      setConfirmExpense(null); load(); showToast('Expense deleted');
    } catch (e) { showToast(e.message, true); }
  }
  const set = (k) => (e) => {
    setEdit({ ...edit, [k]: e.target.value });
    setFieldErrors((current) => ({ ...current, [k]: '' }));
  };

  return (
    <>
      <div className="page-head">
        <div><h1>Expenses</h1><p>Track every rupee going out — supplies, utilities, salaries and more.</p></div>
        <div className="row">
          <button className="btn" disabled={!rows.length} onClick={() => downloadCSV(`expenses_${month}.csv`, [
            ['Date', 'Title', 'Category', 'Amount', 'Payment', 'Notes'],
            ...rows.map((r) => [r.expense_date, r.title, r.category, r.amount, r.payment_method, r.notes]),
          ])}><Download size={16} /> Export</button>
          <button className="btn primary" onClick={() => { setFieldErrors({}); setEdit(blank()); }}><Plus size={16} /> Add expense</button>
        </div>
      </div>

      <div className="grid g3 mb">
        <Stat icon={Wallet} tone="red" label="Total this period" value={m(total)} sub={`${rows.length} entries`} />
        <Stat icon={CalendarDays} tone="amber" label="Spent today" value={m(todayTotal)} />
        <Stat icon={TrendingDown} tone="violet" label="Biggest category" value={byCat[0]?.name || '—'} sub={byCat[0] ? m(byCat[0].value) : ''} />
      </div>

      <div className="grid g-main mb">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="filters">
              <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
              <select value={cat} onChange={(e) => setCat(e.target.value)}>
                <option value="">All categories</option>
                {EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
              <input placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
            </div>
          </div>
          <div className="table-wrap" style={{ marginTop: 14 }}>
            {rows.length === 0 ? <Empty icon={Wallet} text="No expenses recorded for this period" /> : (
              <table>
                <thead><tr><th>Date</th><th>Expense</th><th>Category</th><th>Paid by</th><th className="num">Amount</th><th /></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>{fmtDate(r.expense_date)}</td>
                      <td><b>{r.title}</b>{r.notes && <div style={{ color: 'var(--muted)', fontSize: 12 }}>{r.notes}</div>}</td>
                      <td><span className="badge b-cyan">{r.category}</span></td>
                      <td>{r.payment_method}</td>
                      <td className="num"><b>{m(r.amount)}</b></td>
                      <td className="num">
                        <div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                          {isAdmin && <>
                            <button className="btn icon sm" onClick={() => setEdit({ ...r })}><Pencil size={14} /></button>
                            <button className="btn icon sm danger" onClick={() => setConfirmExpense(r)}><Trash2 size={14} /></button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head"><h3>By category</h3></div>
          {byCat.length === 0 ? <Empty icon={Wallet} text="Nothing to chart yet" /> : (
            <div className="card-pad">
              <div style={{ height: 200 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={byCat} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
                      {byCat.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(v) => m(v)} contentStyle={{ borderRadius: 10, border: '1px solid #e5e9f0' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              {byCat.map((c, i) => (
                <div key={c.name} className="row" style={{ justifyContent: 'space-between', padding: '5px 0' }}>
                  <span><i style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 3, background: COLORS[i % COLORS.length], marginRight: 8 }} />{c.name}</span>
                  <b>{m(c.value)}</b>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {edit && (
        <Modal title={edit.id ? 'Edit expense' : 'Add expense'} onClose={() => { setEdit(null); setFieldErrors({}); }}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save expense</button></>}>
          <div className="form-grid">
            <div className="full"><label className="f" htmlFor="expense-title">What was it for?</label><input id="expense-title" autoFocus required value={edit.title}
              className={fieldErrors.title ? 'input-error' : ''} aria-invalid={!!fieldErrors.title}
              aria-describedby={fieldErrors.title ? 'expense-title-error' : undefined}
              onChange={set('title')} placeholder="e.g. Car shampoo 20L" />
              <FieldError id="expense-title-error">{fieldErrors.title}</FieldError></div>
            <div><label className="f" htmlFor="expense-amount">Amount ({settings.currency || '₹'})</label><input id="expense-amount" type="number" min="0.01" step="0.01" required value={edit.amount}
              className={fieldErrors.amount ? 'input-error' : ''} aria-invalid={!!fieldErrors.amount}
              aria-describedby={fieldErrors.amount ? 'expense-amount-error' : undefined}
              onChange={set('amount')} />
              <FieldError id="expense-amount-error">{fieldErrors.amount}</FieldError></div>
            <div><label className="f" htmlFor="expense-date">Date</label><input id="expense-date" type="date" required value={edit.expense_date}
              className={fieldErrors.expense_date ? 'input-error' : ''} aria-invalid={!!fieldErrors.expense_date}
              aria-describedby={fieldErrors.expense_date ? 'expense-date-error' : undefined} onChange={set('expense_date')} />
              <FieldError id="expense-date-error">{fieldErrors.expense_date}</FieldError></div>
            <div><label className="f">Category</label><select value={edit.category} onChange={set('category')}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="f">Paid by</label><select value={edit.payment_method} onChange={set('payment_method')}>{PAYMENT_METHODS.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div className="full"><label className="f">Notes</label><textarea value={edit.notes} onChange={set('notes')} placeholder="Optional" /></div>
          </div>
        </Modal>
      )}
      {confirmExpense && (
        <ConfirmDialog title="Delete expense"
          message={`Delete expense "${confirmExpense.title}"?`}
          confirmText="Delete" danger onCancel={() => setConfirmExpense(null)}
          onConfirm={() => remove(confirmExpense)} />
      )}
      <Toast toast={toast} />
    </>
  );
}
