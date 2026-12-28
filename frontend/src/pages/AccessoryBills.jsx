import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, FileX, Pencil, Plus, Printer, Search, X } from 'lucide-react';
import { api } from '../api';
import { Empty, FieldError, Modal, StatusBadge, Toast, useToast } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';
import { usePrint } from '../printContext.js';
import { useSettings } from '../settings.jsx';
import { addDays, fmtDate, fmtDateTime, money, todayStr } from '../utils';

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export default function AccessoryBills() {
  const { settings } = useSettings();
  const m = (value) => money(value, settings.currency || '₹');
  const printBill = usePrint();
  const [toast, showToast] = useToast();
  const [filters, setFilters] = useState({ from: addDays(todayStr(), -30), to: todayStr(), q: '', status: '', payment: '' });
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);
  const [editing, setEditing] = useState(null);
  const [products, setProducts] = useState([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = useCallback(
    () => api.accessorySales(filters).then(setRows).catch((error) => showToast(error.message, true)),
    [filters, showToast],
  );
  useEffect(() => { load(); }, [load]);

  const paidTotal = useMemo(() => rows.filter((sale) => sale.status === 'Paid').reduce((sum, sale) => sum + sale.total, 0), [rows]);
  const editSubtotal = editing ? round2(editing.items.reduce((sum, item) => sum + round2(Number(item.price) * Number(item.qty)), 0)) : 0;
  const editDiscount = Math.min(Number(editing?.discount) || 0, editSubtotal);
  const editTaxAmount = editing ? round2(((editSubtotal - editDiscount) * (Number(editing.tax_percent) || 0)) / 100) : 0;
  const editTotal = round2(editSubtotal - editDiscount + editTaxAmount);

  const setFilter = (field) => (event) => setFilters((current) => ({ ...current, [field]: event.target.value }));
  const updateEditing = (field, value) => {
    setEditing((current) => current && { ...current, [field]: value });
    setFieldErrors((current) => ({ ...current, [field]: '' }));
  };

  async function open(id) {
    try {
      setView(await api.accessorySale(id));
    } catch (error) {
      showToast(error.message, true);
    }
  }

  async function openEdit(id) {
    try {
      const [sale, availableProducts] = await Promise.all([api.accessorySale(id), api.accessories()]);
      setProducts(availableProducts);
      setSelectedProductId('');
      setFieldErrors({});
      const productsById = new Map(availableProducts.map((product) => [product.id, product]));
      setEditing({
        ...sale,
        items: sale.items.map((item, index) => {
          const product = productsById.get(item.product_id);
          return {
            ...item,
            key: item.id || `sale-item-${index}`,
            originalQty: item.qty,
            maxQty: product ? product.stock + item.qty : item.qty,
          };
        }),
      });
    } catch (error) {
      showToast(error.message, true);
    }
  }

  function addProduct() {
    const product = products.find((item) => item.id === selectedProductId);
    if (!product) return;
    const existing = editing.items.find((item) => item.product_id === product.id);
    if (existing && existing.qty >= existing.maxQty) {
      showToast(`Only ${existing.maxQty} ${product.name} can be on this bill with current stock`, true);
      return;
    }
    setEditing((current) => {
      if (!current) return current;
      const line = current.items.find((item) => item.product_id === product.id);
      return {
        ...current,
        items: line
          ? current.items.map((item) => item.product_id === product.id ? { ...item, qty: Number(item.qty) + 1 } : item)
          : [...current.items, {
            key: `product-${product.id}`,
            product_id: product.id,
            name: product.name,
            sku: product.sku || '',
            price: product.price,
            qty: 1,
            originalQty: 0,
            maxQty: product.stock,
          }],
      };
    });
    setSelectedProductId('');
  }

  function updateItem(index, updates) {
    setEditing((current) => current && ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...updates } : item),
    }));
  }

  async function saveEdit() {
    const errors = {};
    if (!editing.customer_name.trim()) errors.customer_name = 'Customer name is required';
    if (!editing.bill_date) errors.bill_date = 'Bill date is required';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;
    if (!editing.items.length) return showToast('Add at least one product', true);
    if (editing.items.some((item) => !Number.isSafeInteger(Number(item.qty)) || Number(item.qty) < 1 || Number(item.qty) > item.maxQty)) {
      return showToast('Each product needs a valid quantity within available stock', true);
    }
    if (!Number.isFinite(Number(editing.discount)) || Number(editing.discount) < 0 ||
        !Number.isFinite(Number(editing.tax_percent)) || Number(editing.tax_percent) < 0) {
      return showToast('Discount and GST must be valid non-negative amounts', true);
    }
    setSaving(true);
    try {
      const updated = await api.updateAccessorySale(editing.id, {
        ...editing,
        items: editing.items.map(({ product_id, qty }) => ({ product_id, qty: Number(qty) })),
      });
      setEditing(null);
      setRows((current) => current.map((sale) => sale.id === updated.id ? { ...sale, ...updated } : sale));
      await load();
      showToast(`Accessory bill ${updated.bill_no} updated`);
    } catch (error) {
      showToast(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function print(id) {
    try {
      printBill(await api.accessorySale(id), false);
    } catch (error) {
      showToast(error.message, true);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Accessory Bills</h1><p>{rows.length} bills • {m(paidTotal)} collected in this range</p></div>
      </div>
      <div className="card card-pad mb">
        <div className="filters">
          <div className="search" style={{ flex: 1, minWidth: 220 }}><Search size={17} /><input placeholder="Search bill no, customer, phone…" value={filters.q} onChange={setFilter('q')} /></div>
          <input type="date" aria-label="From date" value={filters.from} onChange={setFilter('from')} />
          <input type="date" aria-label="To date" value={filters.to} onChange={setFilter('to')} />
          <select aria-label="Filter by payment" value={filters.payment} onChange={setFilter('payment')}><option value="">All payments</option><option>Cash</option><option>UPI</option><option>Card</option></select>
          <select aria-label="Filter by status" value={filters.status} onChange={setFilter('status')}><option value="">All status</option><option>Paid</option><option>Pending</option></select>
        </div>
      </div>
      <div className="card">
        <div className="table-wrap">
          {rows.length === 0 ? <Empty icon={FileX} text="No accessory bills match these filters" /> : (
            <table>
              <thead><tr><th>Bill no.</th><th>Date & time</th><th>Customer</th><th>Payment</th><th>Status</th><th className="num">Total</th><th /></tr></thead>
              <tbody>{rows.map((sale) => (
                <tr key={sale.id}>
                  <td className="mono">{sale.bill_no}</td>
                  <td>{fmtDateTime(sale.createdAt) || fmtDate(sale.bill_date)}</td>
                  <td>{sale.customer_name}<div style={{ color: 'var(--muted)', fontSize: 12 }}>{sale.customer_phone}</div></td>
                  <td>{sale.payment_method}</td>
                  <td><StatusBadge status={sale.status} /></td>
                  <td className="num"><b>{m(sale.total)}</b></td>
                  <td className="num"><div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                    <button className="btn icon sm" title="Edit bill" aria-label={`Edit bill ${sale.bill_no}`} onClick={() => openEdit(sale.id)}><Pencil size={15} /></button>
                    <button className="btn icon sm" title="View bill" aria-label={`View bill ${sale.bill_no}`} onClick={() => open(sale.id)}><Eye size={15} /></button>
                    <button className="btn icon sm" title="Print bill" aria-label={`Print bill ${sale.bill_no}`} onClick={() => print(sale.id)}><Printer size={15} /></button>
                  </div></td>
                </tr>
              ))}</tbody>
            </table>
          )}
        </div>
      </div>

      {view && <Modal wide title={`Accessory bill ${view.bill_no}`} onClose={() => setView(null)}
        footer={<><button className="btn" onClick={() => printBill(view, true)}>Print receipt</button><button className="btn primary" onClick={() => printBill(view, false)}><Printer size={16} /> Print A4</button></>}>
        <Invoice bill={view} />
      </Modal>}

      {editing && <Modal wide title={`Edit accessory bill ${editing.bill_no}`} onClose={() => !saving && (setEditing(null), setFieldErrors({}))}
        footer={<><button className="btn" disabled={saving} onClick={() => { setEditing(null); setFieldErrors({}); }}>Cancel</button>
          <button className="btn primary" disabled={saving} onClick={saveEdit}>{saving ? 'Saving…' : 'Save changes'}</button></>}>
        <div className="form-grid">
          <div><label className="f" htmlFor="accessory-edit-name">Customer name</label><input id="accessory-edit-name" required value={editing.customer_name}
            className={fieldErrors.customer_name ? 'input-error' : ''} aria-invalid={!!fieldErrors.customer_name}
            aria-describedby={fieldErrors.customer_name ? 'accessory-edit-name-error' : undefined}
            onChange={(event) => updateEditing('customer_name', event.target.value)} />
            <FieldError id="accessory-edit-name-error">{fieldErrors.customer_name}</FieldError></div>
          <div><label className="f" htmlFor="accessory-edit-phone">Phone</label><input id="accessory-edit-phone" value={editing.customer_phone} onChange={(event) => updateEditing('customer_phone', event.target.value)} /></div>
          <div><label className="f" htmlFor="accessory-edit-date">Bill date</label><input id="accessory-edit-date" type="date" required value={editing.bill_date}
            className={fieldErrors.bill_date ? 'input-error' : ''} aria-invalid={!!fieldErrors.bill_date}
            aria-describedby={fieldErrors.bill_date ? 'accessory-edit-date-error' : undefined}
            onChange={(event) => updateEditing('bill_date', event.target.value)} />
            <FieldError id="accessory-edit-date-error">{fieldErrors.bill_date}</FieldError></div>
          <div><label className="f" htmlFor="accessory-edit-status">Status</label><select id="accessory-edit-status" value={editing.status} onChange={(event) => updateEditing('status', event.target.value)}><option>Paid</option><option>Pending</option></select></div>
          <div><label className="f" htmlFor="accessory-edit-payment">Payment method</label><select id="accessory-edit-payment" value={editing.payment_method} onChange={(event) => updateEditing('payment_method', event.target.value)}><option>Cash</option><option>UPI</option><option>Card</option></select></div>
          <div><label className="f" htmlFor="accessory-edit-discount">Discount ({settings.currency || '₹'})</label><input id="accessory-edit-discount" type="number" min="0" step="0.01" value={editing.discount} onChange={(event) => updateEditing('discount', event.target.value)} /></div>
          <div><label className="f" htmlFor="accessory-edit-tax">GST %</label><input id="accessory-edit-tax" type="number" min="0" step="0.01" value={editing.tax_percent} onChange={(event) => updateEditing('tax_percent', event.target.value)} /></div>
          <div className="full"><label className="f" htmlFor="accessory-edit-notes">Notes</label><input id="accessory-edit-notes" value={editing.notes} onChange={(event) => updateEditing('notes', event.target.value)} /></div>
          <div className="full card card-pad">
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}><h3>Products</h3></div>
            <div className="bill-service-picker">
              <select aria-label="Choose an accessory to add" value={selectedProductId} onChange={(event) => setSelectedProductId(event.target.value)}>
                <option value="">{products.length ? 'Choose an accessory' : 'No active accessories'}</option>
                {products.map((product) => <option key={product.id} value={product.id}>{product.name} — {m(product.price)} ({product.stock} in stock)</option>)}
              </select>
              <button className="btn primary sm" disabled={!selectedProductId} onClick={addProduct}><Plus size={14} /> Add item</button>
            </div>
            {editing.items.map((item, index) => (
              <div className="bill-edit-item" key={item.key} style={{ gridTemplateColumns: 'minmax(0, 1fr) 110px auto' }}>
                <div><b>{item.name}</b><div style={{ color: 'var(--muted)', fontSize: 12 }}>{m(item.price)} each</div></div>
                <input aria-label={`${item.name} quantity`} type="number" min="1" max={item.maxQty} step="1" value={item.qty}
                  onChange={(event) => updateItem(index, { qty: event.target.value })} />
                <button className="btn icon sm danger" title="Remove item" aria-label={`Remove ${item.name}`} onClick={() => setEditing((current) => ({ ...current, items: current.items.filter((_, itemIndex) => itemIndex !== index) }))}><X size={14} /></button>
              </div>
            ))}
            <div className="totals" style={{ marginTop: 14 }}>
              <div><span>Subtotal</span><span>{m(editSubtotal)}</span></div>
              {editDiscount > 0 && <div><span>Discount</span><span>- {m(editDiscount)}</span></div>}
              {Number(editing.tax_percent) > 0 && <div><span>GST ({editing.tax_percent}%)</span><span>{m(editTaxAmount)}</span></div>}
              <div className="grand"><span>Total</span><span>{m(editTotal)}</span></div>
            </div>
          </div>
        </div>
      </Modal>}
      <Toast toast={toast} />
    </>
  );
}
