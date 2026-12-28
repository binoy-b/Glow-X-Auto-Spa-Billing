import { useEffect, useMemo, useState } from 'react';
import { Minus, Package, Plus, Printer, Receipt, Search, ShoppingCart, Trash2 } from 'lucide-react';
import { api } from '../api';
import { Empty, FieldError, Modal, Toast, useToast } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';
import { usePrint } from '../printContext.js';
import { useSettings } from '../settings.jsx';
import { money, PAYMENT_METHODS, todayStr } from '../utils';

const blank = () => ({
  customer_name: '', customer_phone: '', discount: '', payment_method: 'Cash',
  status: 'Paid', notes: '', bill_date: todayStr(),
});

export default function AccessoryBilling() {
  const { settings } = useSettings();
  const currency = settings.currency || '₹';
  const m = (value) => money(value, currency);
  const printBill = usePrint();
  const [toast, showToast] = useToast();
  const [products, setProducts] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [cart, setCart] = useState([]);
  const [form, setForm] = useState(blank());
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [taxPercent, setTaxPercent] = useState(Number(settings.tax_percent) || 0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});

  async function reload() {
    try {
      setProducts(await api.accessories());
      setLoadError('');
    } catch (error) {
      setProducts([]);
      setLoadError(error.message);
      throw error;
    }
  }
  useEffect(() => {
    reload().catch((error) => showToast(error.message, true));
  }, []);
  useEffect(() => { setTaxPercent(Number(settings.tax_percent) || 0); }, [settings.tax_percent]);

  const categories = useMemo(() => ['All', ...new Set(products.map((item) => item.category))], [products]);
  const visible = products.filter((item) =>
    (category === 'All' || item.category === category) &&
    `${item.name} ${item.sku || ''}`.toLowerCase().includes(search.toLowerCase()));
  const subtotal = cart.reduce((sum, item) => sum + Number(item.price) * item.qty, 0);
  const discount = Math.min(Number(form.discount) || 0, subtotal);
  const taxAmount = Math.round(((subtotal - discount) * taxPercent)) / 100;
  const total = Math.round((subtotal - discount + taxAmount) * 100) / 100;

  function add(item) {
    const existing = cart.find((line) => line.product_id === item.id);
    if (existing?.qty >= item.stock) {
      showToast(`Only ${item.stock} ${item.name} in stock`, true);
      return;
    }
    setCart((current) => {
      const existing = current.find((line) => line.product_id === item.id);
      return existing
        ? current.map((line) => line.product_id === item.id ? { ...line, qty: line.qty + 1 } : line)
        : [...current, { product_id: item.id, name: item.name, sku: item.sku, price: item.price, stock: item.stock, qty: 1 }];
    });
  }

  function updateQty(index, qty) {
    setCart((current) => current.map((line, lineIndex) => lineIndex === index
      ? { ...line, qty: Math.min(line.stock, Math.max(1, qty)) }
      : line));
  }

  async function checkout() {
    const errors = {};
    if (!form.customer_name.trim()) errors.customer_name = 'Customer name is required';
    if (!form.bill_date) errors.bill_date = 'Bill date is required';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    if (!cart.length) {
      showToast('Add at least one accessory', true);
      return;
    }
    setSaving(true);
    try {
      const sale = await api.addAccessorySale({
        ...form,
        discount,
        tax_percent: taxPercent,
        items: cart.map(({ product_id, qty }) => ({ product_id, qty })),
      });
      setSaved(sale);
      setCart([]);
      setForm(blank());
      setFieldErrors({});
      showToast(`Sale ${sale.bill_no} saved`);
      try {
        await reload();
      } catch (error) {
        showToast(`Sale saved, but inventory refresh failed: ${error.message}`, true);
      }
    } catch (error) {
      showToast(error.message, true);
      try {
        await reload();
      } catch (reloadError) {
        showToast(`Could not refresh inventory: ${reloadError.message}`, true);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Accessory billing</h1><p>Sell retail products and track stock automatically.</p></div>
      </div>
      {loadError && <div className="auth-error mb" role="alert">
        Could not load products: {loadError}
        <button className="btn sm" style={{ marginLeft: 10 }} onClick={() => reload().catch((error) => showToast(error.message, true))}>Try again</button>
      </div>}

      <div className="pos-grid">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 0 }}>
            <div className="search"><Search size={17} /><input placeholder="Search products or SKU…" value={search} onChange={(event) => setSearch(event.target.value)} /></div>
          </div>
          <div className="chips">{categories.map((value) => <button key={value} className={'chip' + (category === value ? ' on' : '')} onClick={() => setCategory(value)}>{value}</button>)}</div>
          <div className="svc-grid accessory-svc-grid">
            {!loadError && visible.length === 0 && <Empty icon={Package} text={search ? 'No products match your search' : 'No accessories available. Add products in Accessories inventory.'} />}
            {visible.map((item) => (
              <button key={item.id} className="svc" disabled={item.stock < 1} onClick={() => add(item)}>
                <small>{item.category} {item.sku && `· ${item.sku}`}</small>
                <b>{item.name}</b>
                <span>{m(item.price)}</span>
                <small className={item.stock < 1 ? 'neg' : ''}>{item.stock} in stock</small>
              </button>
            ))}
          </div>
        </div>

        <div className="sticky">
          <div className="card card-pad mb">
            <h3 style={{ marginBottom: 14 }}>Customer</h3>
            <div className="form-grid">
              <div><label className="f" htmlFor="accessory-customer-name">Customer name</label><input id="accessory-customer-name" required value={form.customer_name}
                className={fieldErrors.customer_name ? 'input-error' : ''} aria-invalid={!!fieldErrors.customer_name}
                aria-describedby={fieldErrors.customer_name ? 'accessory-customer-name-error' : undefined}
                onChange={(event) => { setForm({ ...form, customer_name: event.target.value }); setFieldErrors({ ...fieldErrors, customer_name: '' }); }} />
                <FieldError id="accessory-customer-name-error">{fieldErrors.customer_name}</FieldError></div>
              <div><label className="f">Phone</label><input value={form.customer_phone} onChange={(event) => setForm({ ...form, customer_phone: event.target.value })} inputMode="tel" /></div>
              <div><label className="f" htmlFor="accessory-bill-date">Bill date</label><input id="accessory-bill-date" type="date" required value={form.bill_date}
                className={fieldErrors.bill_date ? 'input-error' : ''} aria-invalid={!!fieldErrors.bill_date}
                aria-describedby={fieldErrors.bill_date ? 'accessory-bill-date-error' : undefined}
                onChange={(event) => { setForm({ ...form, bill_date: event.target.value }); setFieldErrors({ ...fieldErrors, bill_date: '' }); }} />
                <FieldError id="accessory-bill-date-error">{fieldErrors.bill_date}</FieldError></div>
              <div><label className="f">Status</label><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option>Paid</option><option>Pending</option></select></div>
            </div>
          </div>

          <div className="card card-pad">
            <h3 style={{ marginBottom: 6 }}>Sale items</h3>
            {cart.length === 0 ? <Empty icon={ShoppingCart} text="Tap a product to add it" /> : cart.map((item, index) => (
              <div className="cart-item" key={item.product_id}>
                <div><b>{item.name}</b><div style={{ color: 'var(--muted)', fontSize: 12 }}>{m(item.price)} each</div></div>
                <div className="qty">
                  <button aria-label={`Decrease ${item.name}`} onClick={() => updateQty(index, item.qty - 1)}><Minus size={13} /></button>
                  <span>{item.qty}</span>
                  <button aria-label={`Increase ${item.name}`} disabled={item.qty >= item.stock} onClick={() => updateQty(index, item.qty + 1)}><Plus size={13} /></button>
                </div>
                <div className="row" style={{ gap: 6 }}>
                  <b style={{ minWidth: 64, textAlign: 'right' }}>{m(item.price * item.qty)}</b>
                  <button className="btn icon sm danger" aria-label={`Remove ${item.name}`} onClick={() => setCart((current) => current.filter((_, lineIndex) => lineIndex !== index))}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}

            <div className="form-grid" style={{ marginTop: 14 }}>
              <div><label className="f">Discount ({currency})</label><input type="number" min="0" value={form.discount} onChange={(event) => setForm({ ...form, discount: event.target.value })} /></div>
              <div><label className="f">GST %</label><input type="number" min="0" value={taxPercent} onChange={(event) => setTaxPercent(Number(event.target.value) || 0)} /></div>
            </div>
            <div className="totals" style={{ marginTop: 14 }}>
              <div><span>Subtotal</span><span>{m(subtotal)}</span></div>
              {discount > 0 && <div><span>Discount</span><span>- {m(discount)}</span></div>}
              {taxPercent > 0 && <div><span>GST ({taxPercent}%)</span><span>{m(taxAmount)}</span></div>}
              <div className="grand"><span>Total</span><span>{m(total)}</span></div>
            </div>
            <label className="f" style={{ marginTop: 14 }}>Payment method</label>
            <div className="pay-opts">{PAYMENT_METHODS.map((method) => (
              <button key={method} className={form.payment_method === method ? 'on' : ''} onClick={() => setForm({ ...form, payment_method: method })}>{method}</button>
            ))}</div>
            <div style={{ marginTop: 14 }}><label className="f">Notes</label><input value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Optional" /></div>
            <button className="btn primary" style={{ width: '100%', marginTop: 18 }} disabled={saving || !cart.length} onClick={checkout}>
              <Receipt size={16} /> {saving ? 'Processing…' : 'Complete sale'}
            </button>
          </div>
        </div>
      </div>

      {saved && (
        <Modal wide title="Accessory sale saved" onClose={() => setSaved(null)}
          footer={<><button className="btn" onClick={() => printBill(saved, true)}><Receipt size={16} /> Print receipt (80mm)</button>
            <button className="btn primary" onClick={() => printBill(saved, false)}><Printer size={16} /> Print invoice (A4)</button></>}>
          <Invoice bill={saved} />
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
