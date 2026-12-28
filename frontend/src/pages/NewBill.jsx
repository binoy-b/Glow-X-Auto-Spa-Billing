import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Printer, Save, Search, Trash2, ShoppingBag, CheckCircle2, Receipt } from 'lucide-react';
import { api } from '../api';
import { FieldError, Modal, Toast, useToast, Empty } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';
import { usePrint } from '../printContext.js';
import { useSettings } from '../settings.jsx';
import { PAYMENT_METHODS, VEHICLE_TYPES, money, todayStr } from '../utils';

const blank = () => ({
  customer_name: '', customer_phone: '', vehicle_no: '', vehicle_type: 'Sedan',
  discount: '', payment_method: 'Cash', status: 'Paid', notes: '', bill_date: todayStr(),
});

export default function NewBill() {
  const { settings } = useSettings();
  const cur = settings.currency || '₹';
  const m = (n) => money(n, cur);
  const printBill = usePrint();
  const [toast, showToast] = useToast();

  const [services, setServices] = useState([]);
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState([]);
  const [form, setForm] = useState(blank());
  const [taxPercent, setTaxPercent] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => { api.services().then(setServices); }, []);
  useEffect(() => { setTaxPercent(Number(settings.tax_percent) || 0); }, [settings.tax_percent]);

  const cats = useMemo(() => ['All', ...new Set(services.map((s) => s.category))], [services]);
  const visible = services.filter((s) => (cat === 'All' || s.category === cat) && s.name.toLowerCase().includes(q.toLowerCase()));

  const set = (k) => (e) => {
    setForm((current) => ({ ...current, [k]: e.target.value }));
    setFieldErrors((current) => ({ ...current, [k]: '' }));
  };

  const add = (s) =>
    setCart((c) => {
      const f = c.find((i) => i.service_id === s.id);
      return f ? c.map((i) => (i === f ? { ...i, qty: i.qty + 1 } : i)) : [...c, { service_id: s.id, name: s.name, price: s.price, qty: 1 }];
    });
  const addCustom = () => setCart((c) => [...c, { service_id: null, name: 'Custom service', price: 0, qty: 1, custom: true, key: Date.now() }]);
  const upd = (idx, patch) => setCart((c) => c.map((i, n) => (n === idx ? { ...i, ...patch } : i)));
  const del = (idx) => setCart((c) => c.filter((_, n) => n !== idx));

  const subtotal = cart.reduce((s, i) => s + (Number(i.price) || 0) * i.qty, 0);
  const discount = Math.min(Number(form.discount) || 0, subtotal);
  const taxAmount = Math.round(((subtotal - discount) * taxPercent)) / 100;
  const total = Math.round((subtotal - discount + taxAmount) * 100) / 100;

  async function save(thenPrint) {
    const errors = {};
    if (!form.customer_name.trim()) errors.customer_name = 'Customer name is required';
    if (!form.vehicle_no.trim()) errors.vehicle_no = 'Vehicle number is required';
    if (!form.bill_date) errors.bill_date = 'Bill date is required';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    if (cart.length === 0) return showToast('Add at least one service', true);
    if (cart.some((i) => !i.name.trim())) return showToast('Every item needs a name', true);
    setSaving(true);
    try {
      const bill = await api.addBill({ ...form, discount, tax_percent: taxPercent, items: cart });
      setSaved(bill);
      setCart([]);
      setForm(blank());
      setFieldErrors({});
      showToast(`Bill ${bill.bill_no} saved`);
      if (thenPrint) printBill(bill, false);
    } catch (e) {
      showToast(e.message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>New Bill</h1><p>Pick services, add customer details, save and print.</p></div>
      </div>

      <div className="pos-grid">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="search">
              <Search size={17} />
              <input placeholder="Search services…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
          <div className="chips">
            {cats.map((c) => <button key={c} className={'chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>)}
          </div>
          <div className="svc-grid">
            {visible.length === 0 && <Empty icon={ShoppingBag} text={q ? 'No services match your search' : 'No services available yet'} />}
            {visible.map((s) => (
              <button key={s.id} className="svc" onClick={() => add(s)}>
                <small>{s.category}</small>
                <b>{s.name}</b>
                <span>{m(s.price)}</span>
              </button>
            ))}
            <button className="svc" onClick={addCustom} style={{ borderStyle: 'dashed' }}>
              <small>Other</small><b>Custom service</b><span>+ Add</span>
            </button>
          </div>
        </div>

        <div className="sticky">
          <div className="card card-pad mb">
            <h3 style={{ marginBottom: 14 }}>Customer & vehicle</h3>
            <div className="form-grid">
              <div><label className="f" htmlFor="bill-customer-name">Customer name</label><input id="bill-customer-name" required value={form.customer_name}
                className={fieldErrors.customer_name ? 'input-error' : ''} aria-invalid={!!fieldErrors.customer_name}
                aria-describedby={fieldErrors.customer_name ? 'bill-customer-name-error' : undefined} onChange={set('customer_name')} />
                <FieldError id="bill-customer-name-error">{fieldErrors.customer_name}</FieldError></div>
              <div><label className="f">Phone</label><input value={form.customer_phone} onChange={set('customer_phone')} inputMode="tel" /></div>
              <div><label className="f" htmlFor="bill-vehicle-no">Vehicle no.</label><input id="bill-vehicle-no" required value={form.vehicle_no}
                className={fieldErrors.vehicle_no ? 'input-error' : ''} aria-invalid={!!fieldErrors.vehicle_no}
                aria-describedby={fieldErrors.vehicle_no ? 'bill-vehicle-no-error' : undefined}
                onChange={set('vehicle_no')} placeholder="KL 01 AB 1234" style={{ textTransform: 'uppercase' }} />
                <FieldError id="bill-vehicle-no-error">{fieldErrors.vehicle_no}</FieldError></div>
              <div><label className="f">Vehicle type</label>
                <select value={form.vehicle_type} onChange={set('vehicle_type')}>{VEHICLE_TYPES.map((v) => <option key={v}>{v}</option>)}</select>
              </div>
              <div className="full"><label className="f" htmlFor="bill-date">Bill date</label><input id="bill-date" type="date" required value={form.bill_date}
                className={fieldErrors.bill_date ? 'input-error' : ''} aria-invalid={!!fieldErrors.bill_date}
                aria-describedby={fieldErrors.bill_date ? 'bill-date-error' : undefined} onChange={set('bill_date')} />
                <FieldError id="bill-date-error">{fieldErrors.bill_date}</FieldError></div>
            </div>
          </div>

          <div className="card card-pad">
            <h3 style={{ marginBottom: 6 }}>Bill items</h3>
            {cart.length === 0 ? <Empty icon={ShoppingBag} text="Tap a service to add it" /> : cart.map((i, idx) => (
              <div className="cart-item" key={i.key ?? i.service_id}>
                <div>
                  {i.custom ? (
                    <div className="form-grid" style={{ gap: 8 }}>
                      <input value={i.name} onChange={(e) => upd(idx, { name: e.target.value })} />
                      <input type="number" min="0" value={i.price} onChange={(e) => upd(idx, { price: e.target.value })} />
                    </div>
                  ) : (<><b>{i.name}</b><div style={{ color: 'var(--muted)', fontSize: 12 }}>{m(i.price)} each</div></>)}
                </div>
                <div className="qty">
                  <button onClick={() => upd(idx, { qty: Math.max(1, i.qty - 1) })}><Minus size={13} /></button>
                  <span>{i.qty}</span>
                  <button onClick={() => upd(idx, { qty: i.qty + 1 })}><Plus size={13} /></button>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <b style={{ minWidth: 64, textAlign: 'right' }}>{m((Number(i.price) || 0) * i.qty)}</b>
                  <button className="btn icon sm danger" onClick={() => del(idx)}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}

            <div className="form-grid" style={{ marginTop: 14 }}>
              <div><label className="f">Discount ({cur})</label><input type="number" min="0" value={form.discount} onChange={set('discount')} /></div>
              <div><label className="f">GST %</label><input type="number" min="0" value={taxPercent} onChange={(e) => setTaxPercent(Number(e.target.value) || 0)} /></div>
            </div>

            <div className="totals" style={{ marginTop: 14 }}>
              <div><span>Subtotal</span><span>{m(subtotal)}</span></div>
              {discount > 0 && <div><span>Discount</span><span>- {m(discount)}</span></div>}
              {taxPercent > 0 && <div><span>GST ({taxPercent}%)</span><span>{m(taxAmount)}</span></div>}
              <div className="grand"><span>Total</span><span>{m(total)}</span></div>
            </div>

            <label className="f" style={{ marginTop: 14 }}>Payment method</label>
            <div className="pay-opts">
              {PAYMENT_METHODS.map((p) => <button key={p} className={form.payment_method === p ? 'on' : ''} onClick={() => setForm({ ...form, payment_method: p })}>{p}</button>)}
            </div>

            <div className="form-grid" style={{ marginTop: 14 }}>
              <div><label className="f">Status</label>
                <select value={form.status} onChange={set('status')}><option>Paid</option><option>Pending</option></select>
              </div>
              <div><label className="f">Notes</label><input value={form.notes} onChange={set('notes')} placeholder="Optional" /></div>
            </div>

            <div className="row" style={{ marginTop: 18 }}>
              <button className="btn" style={{ flex: 1 }} disabled={saving || !cart.length} onClick={() => save(false)}><Save size={16} /> Save</button>
              <button className="btn primary" style={{ flex: 1.4 }} disabled={saving || !cart.length} onClick={() => save(true)}><Printer size={16} /> Save & Print</button>
            </div>
          </div>
        </div>
      </div>

      {saved && (
        <Modal wide title={<span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><CheckCircle2 size={20} color="#10b981" /> Bill saved</span>} onClose={() => setSaved(null)}
          footer={<>
            <button className="btn" onClick={() => printBill(saved, true)}><Receipt size={16} /> Print receipt (80mm)</button>
            <button className="btn primary" onClick={() => printBill(saved, false)}><Printer size={16} /> Print invoice (A4)</button>
          </>}>
          <Invoice bill={saved} />
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
