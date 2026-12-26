import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Printer, Receipt, Search, Trash2, CheckCircle2, FileX } from 'lucide-react';
import { api } from '../api';
import { ConfirmDialog, Empty, Modal, StatusBadge, Toast, useToast } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';
import { usePrint } from '../printContext.js';
import { useSettings } from '../settings.jsx';
import { useAuth } from '../auth.jsx';
import { addDays, downloadCSV, fmtDate, money, todayStr } from '../utils';

export default function Bills() {
  const { settings } = useSettings();
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const m = (n) => money(n, settings.currency || '₹');
  const printBill = usePrint();
  const [toast, showToast] = useToast();

  const [f, setF] = useState({ from: addDays(todayStr(), -30), to: todayStr(), q: '', payment: '', status: '' });
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);

  const load = useCallback(() => api.bills(f).then(setRows).catch((e) => showToast(e.message, true)), [f, showToast]);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const total = rows.filter((r) => r.status === 'Paid').reduce((s, r) => s + r.total, 0);

  async function open(id) { setView(await api.bill(id)); }
  async function markPaid(b) {
    const nb = await api.updateBillStatus(b.id, { status: 'Paid' });
    setView(nb); load(); showToast('Marked as paid');
  }
  async function remove(b) {
    try {
      await api.deleteBill(b.id);
      setConfirmDelete(null); setView(null); load(); showToast('Bill deleted');
    } catch (e) { showToast(e.message, true); }
  }
  function exportCSV() {
    downloadCSV(`bills_${f.from}_to_${f.to}.csv`, [
      ['Bill No', 'Date', 'Customer', 'Phone', 'Vehicle', 'Subtotal', 'Discount', 'Tax', 'Total', 'Payment', 'Status'],
      ...rows.map((r) => [r.bill_no, r.bill_date, r.customer_name, r.customer_phone, r.vehicle_no, r.subtotal, r.discount, r.tax_amount, r.total, r.payment_method, r.status]),
    ]);
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Bills</h1><p>{rows.length} bills • {m(total)} collected in this range</p></div>
        <button className="btn" onClick={exportCSV} disabled={!rows.length}><Download size={16} /> Export CSV</button>
      </div>

      <div className="card card-pad mb">
        <div className="filters">
          <div className="search" style={{ flex: 1, minWidth: 220 }}>
            <Search size={17} />
            <input placeholder="Search bill no, name, vehicle, phone…" value={f.q} onChange={set('q')} />
          </div>
          <input type="date" value={f.from} onChange={set('from')} />
          <input type="date" value={f.to} onChange={set('to')} />
          <select value={f.payment} onChange={set('payment')}><option value="">All payments</option><option>Cash</option><option>UPI</option><option>Card</option></select>
          <select value={f.status} onChange={set('status')}><option value="">All status</option><option>Paid</option><option>Pending</option></select>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          {rows.length === 0 ? <Empty icon={FileX} text="No bills match these filters" /> : (
            <table>
              <thead><tr><th>Bill no.</th><th>Date</th><th>Customer</th><th>Vehicle</th><th>Payment</th><th>Status</th><th className="num">Total</th><th /></tr></thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">{b.bill_no}</td>
                    <td>{fmtDate(b.bill_date)}</td>
                    <td>{b.customer_name || 'Walk-in'}<div style={{ color: 'var(--muted)', fontSize: 12 }}>{b.customer_phone}</div></td>
                    <td>{b.vehicle_no || '—'}</td>
                    <td>{b.payment_method}</td>
                    <td><StatusBadge status={b.status} /></td>
                    <td className="num"><b>{m(b.total)}</b></td>
                    <td className="num">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                        <button className="btn icon sm" title="View" onClick={() => open(b.id)}><Eye size={15} /></button>
                        <button className="btn icon sm" title="Print" onClick={async () => printBill(await api.bill(b.id), false)}><Printer size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {view && (
        <Modal wide title={`Bill ${view.bill_no}`} onClose={() => setView(null)}
          footer={<>
            {isAdmin && <button className="btn danger" onClick={() => setConfirmDelete(view)}><Trash2 size={16} /> Delete</button>}
            {view.status !== 'Paid' && <button className="btn" onClick={() => markPaid(view)}><CheckCircle2 size={16} /> Mark paid</button>}
            <button className="btn" onClick={() => printBill(view, true)}><Receipt size={16} /> Receipt</button>
            <button className="btn primary" onClick={() => printBill(view, false)}><Printer size={16} /> Print A4</button>
          </>}>
          <Invoice bill={view} />
        </Modal>
      )}
      {confirmDelete && (
        <ConfirmDialog title="Delete bill"
          message={`Delete bill ${confirmDelete.bill_no}? This will also change your reports.`}
          confirmText="Delete" danger onCancel={() => setConfirmDelete(null)}
          onConfirm={() => remove(confirmDelete)} />
      )}
      <Toast toast={toast} />
    </>
  );
}
