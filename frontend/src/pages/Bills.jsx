import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Pencil, Printer, Receipt, Search, Trash2, CheckCircle2, FileX, Plus, X } from 'lucide-react';
import { api } from '../api';
import { ConfirmDialog, Empty, FieldError, Modal, StatusBadge, Toast, useToast } from '../components/ui.jsx';
import Invoice from '../components/Invoice.jsx';
import { usePrint } from '../printContext.js';
import { useSettings } from '../settings.jsx';
import { useAuth } from '../auth.jsx';
import { addDays, downloadCSV, fmtDate, fmtDateTime, money, todayStr, VEHICLE_TYPES, PAYMENT_METHODS } from '../utils';

const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

export default function Bills() {
  const { settings } = useSettings();
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const m = (n) => money(n, settings.currency || '₹');
  const printBill = usePrint();
  const [toast, showToast] = useToast();

  const [f, setF] = useState({ from: addDays(todayStr(), -30), to: todayStr(), q: '', payment: '', status: '' });
  const [rows, setRows] = useState([]);
  const [services, setServices] = useState([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [view, setView] = useState(null);
  const [editing, setEditing] = useState(null);
  const [showServicePicker, setShowServicePicker] = useState(false);
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [billErrors, setBillErrors] = useState({});

  const load = useCallback(() => api.bills(f).then(setRows).catch((e) => showToast(e.message, true)), [f, showToast]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    api.services()
      .then(setServices)
      .catch((error) => showToast(error.message, true))
      .finally(() => setServicesLoading(false));
  }, [showToast]);

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const total = rows.filter((r) => r.status === 'Paid').reduce((s, r) => s + r.total, 0);
  const editSubtotal = editing ? round2(editing.items.reduce((sum, item) => sum + round2((Number(item.price) || 0) * (Number(item.qty) || 0)), 0)) : 0;
  const editDiscount = Math.min(Number(editing?.discount) || 0, editSubtotal);
  const editTaxPercent = Number(editing?.tax_percent) || 0;
  const editTaxAmount = round2(((editSubtotal - editDiscount) * editTaxPercent) / 100);
  const editTotal = round2(editSubtotal - editDiscount + editTaxAmount);

  async function open(id) { setView(await api.bill(id)); }
  async function openEdit(id) {
    try {
      const bill = await api.bill(id);
      setEditing({ ...bill, items: bill.items.map((item, index) => ({ ...item, key: item.id || `item-${index}` })) });
      setBillErrors({});
      setShowServicePicker(false);
      setSelectedServiceId('');
    } catch (error) {
      showToast(error.message, true);
    }
  }
  function updateEditing(field, value) {
    setEditing((current) => current && { ...current, [field]: value });
    setBillErrors((current) => ({ ...current, [field]: '' }));
  }
  function updateEditingItem(index, updates) {
    setEditing((current) => current && ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, ...updates } : item),
    }));
  }
  function addCustomEditingItem() {
    setEditing((current) => current && ({
      ...current,
      items: [...current.items, { key: `new-${Date.now()}-${Math.random()}`, service_id: null, name: '', price: 0, qty: 1 }],
    }));
  }
  function addSelectedService() {
    const service = services.find((item) => item.id === selectedServiceId);
    if (!service) return;
    setEditing((current) => {
      if (!current) return current;
      const existing = current.items.findIndex((item) => item.service_id === service.id && Number(item.price) === Number(service.price));
      if (existing >= 0) {
        return {
          ...current,
          items: current.items.map((item, index) => index === existing ? { ...item, qty: Number(item.qty) + 1 } : item),
        };
      }
      return {
        ...current,
        items: [...current.items, {
          key: `service-${service.id}-${Date.now()}`,
          service_id: service.id,
          name: service.name,
          price: service.price,
          qty: 1,
        }],
      };
    });
    setSelectedServiceId('');
    setShowServicePicker(false);
  }
  function removeEditingItem(index) {
    setEditing((current) => current && ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  }
  async function saveEdit() {
    const errors = {};
    if (!editing.customer_name.trim()) errors.customer_name = 'Customer name is required';
    if (!editing.vehicle_no.trim()) errors.vehicle_no = 'Vehicle number is required';
    if (!editing.bill_date) errors.bill_date = 'Bill date is required';
    setBillErrors(errors);
    if (Object.keys(errors).length) return;
    if (!editing.items.length) return showToast('Add at least one service', true);
    if (editing.items.some((item) => !item.name.trim() || item.price === '' || !Number.isFinite(Number(item.price)) || Number(item.price) < 0 || !Number.isInteger(Number(item.qty)) || Number(item.qty) < 1)) {
      return showToast('Each item needs a name, valid price, and quantity of at least 1', true);
    }
    if (!Number.isFinite(Number(editing.discount)) || Number(editing.discount) < 0 || !Number.isFinite(Number(editing.tax_percent)) || Number(editing.tax_percent) < 0) {
      return showToast('Discount and GST must be valid non-negative amounts', true);
    }
    setSavingEdit(true);
    try {
      const updated = await api.updateBill(editing.id, {
        ...editing,
        items: editing.items.map(({ service_id, name, price, qty }) => ({ service_id, name: name.trim(), price: Number(price), qty: Number(qty) })),
      });
      setEditing(null);
      setBillErrors({});
      setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
      load();
      showToast(`Bill ${updated.bill_no} updated`);
    } catch (error) {
      showToast(error.message, true);
    } finally {
      setSavingEdit(false);
    }
  }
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
      ['Bill No', 'Date & time', 'Customer', 'Phone', 'Vehicle', 'Subtotal', 'Discount', 'Tax', 'Total', 'Payment', 'Status'],
      ...rows.map((r) => [r.bill_no, fmtDateTime(r.createdAt) || fmtDate(r.bill_date), r.customer_name, r.customer_phone, r.vehicle_no, r.subtotal, r.discount, r.tax_amount, r.total, r.payment_method, r.status]),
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
              <thead><tr><th>Bill no.</th><th>Date & time</th><th>Customer</th><th>Vehicle</th><th>Payment</th><th>Status</th><th className="num">Total</th><th /></tr></thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td className="mono">{b.bill_no}</td>
                    <td>{fmtDateTime(b.createdAt) || fmtDate(b.bill_date)}</td>
                    <td>{b.customer_name || 'Walk-in'}<div style={{ color: 'var(--muted)', fontSize: 12 }}>{b.customer_phone}</div></td>
                    <td>{b.vehicle_no || '—'}</td>
                    <td>{b.payment_method}</td>
                    <td><StatusBadge status={b.status} /></td>
                    <td className="num"><b>{m(b.total)}</b></td>
                    <td className="num">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                        <button className="btn icon sm" title="Edit bill" aria-label={`Edit bill ${b.bill_no}`} onClick={() => openEdit(b.id)}><Pencil size={15} /></button>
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
      {editing && (
        <Modal wide title={`Edit bill ${editing.bill_no}`} onClose={() => {
          if (!savingEdit) {
            setEditing(null);
            setBillErrors({});
          }
        }}
          footer={<>
            <button className="btn" disabled={savingEdit} onClick={() => setEditing(null)}>Cancel</button>
            <button className="btn primary" disabled={savingEdit} onClick={saveEdit}>{savingEdit ? 'Saving…' : 'Save changes'}</button>
          </>}>
          <div className="form-grid">
            <div><label className="f" htmlFor="edit-customer-name">Customer name</label><input id="edit-customer-name" required value={editing.customer_name}
              className={billErrors.customer_name ? 'input-error' : ''} aria-invalid={!!billErrors.customer_name}
              aria-describedby={billErrors.customer_name ? 'edit-customer-name-error' : undefined}
              onChange={(event) => updateEditing('customer_name', event.target.value)} />
              <FieldError id="edit-customer-name-error">{billErrors.customer_name}</FieldError></div>
            <div><label className="f" htmlFor="edit-customer-phone">Phone</label><input id="edit-customer-phone" value={editing.customer_phone} onChange={(event) => updateEditing('customer_phone', event.target.value)} /></div>
            <div><label className="f" htmlFor="edit-vehicle-no">Vehicle no.</label><input id="edit-vehicle-no" required value={editing.vehicle_no}
              className={billErrors.vehicle_no ? 'input-error' : ''} aria-invalid={!!billErrors.vehicle_no}
              aria-describedby={billErrors.vehicle_no ? 'edit-vehicle-no-error' : undefined}
              onChange={(event) => updateEditing('vehicle_no', event.target.value)} />
              <FieldError id="edit-vehicle-no-error">{billErrors.vehicle_no}</FieldError></div>
            <div><label className="f" htmlFor="edit-vehicle-type">Vehicle type</label>
              <select id="edit-vehicle-type" value={editing.vehicle_type} onChange={(event) => updateEditing('vehicle_type', event.target.value)}>
                {[...new Set([editing.vehicle_type, ...VEHICLE_TYPES].filter(Boolean))].map((type) => <option key={type}>{type}</option>)}
              </select>
            </div>
            <div className="full"><label className="f" htmlFor="edit-bill-date">Bill date</label><input id="edit-bill-date" type="date" required value={editing.bill_date}
              className={billErrors.bill_date ? 'input-error' : ''} aria-invalid={!!billErrors.bill_date}
              aria-describedby={billErrors.bill_date ? 'edit-bill-date-error' : undefined}
              onChange={(event) => updateEditing('bill_date', event.target.value)} />
              <FieldError id="edit-bill-date-error">{billErrors.bill_date}</FieldError></div>

            <div className="full card card-pad">
              <div className="row" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <h3>Bill items</h3>
                <button className="btn sm" onClick={() => setShowServicePicker((shown) => !shown)}><Plus size={14} /> Add item</button>
              </div>
              {showServicePicker && (
                <div className="bill-service-picker">
                  <select aria-label="Choose a service to add" value={selectedServiceId} onChange={(event) => setSelectedServiceId(event.target.value)}>
                    <option value="">{servicesLoading ? 'Loading services…' : services.length ? 'Choose a service' : 'No active services'}</option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>{service.name} — {m(service.price)}</option>
                    ))}
                  </select>
                  <button className="btn primary sm" disabled={!selectedServiceId} onClick={addSelectedService}>Add selected</button>
                  <button className="btn sm" onClick={addCustomEditingItem}>Custom item</button>
                </div>
              )}
              {editing.items.map((item, index) => (
                <div className="bill-edit-item" key={item.key}>
                  <input aria-label={`Item ${index + 1} name`} value={item.name} onChange={(event) => updateEditingItem(index, { name: event.target.value })} placeholder="Service name" />
                  <input aria-label={`Item ${index + 1} price`} type="number" min="0" step="0.01" value={item.price} onChange={(event) => updateEditingItem(index, { price: event.target.value })} placeholder="Price" />
                  <input aria-label={`Item ${index + 1} quantity`} type="number" min="1" step="1" value={item.qty} onChange={(event) => updateEditingItem(index, { qty: event.target.value })} placeholder="Qty" />
                  <button className="btn icon sm danger" title="Remove item" aria-label={`Remove item ${index + 1}`} onClick={() => removeEditingItem(index)}><X size={14} /></button>
                </div>
              ))}
              <div className="form-grid" style={{ marginTop: 14 }}>
                <div><label className="f" htmlFor="edit-discount">Discount ({settings.currency || '₹'})</label><input id="edit-discount" type="number" min="0" step="0.01" value={editing.discount} onChange={(event) => updateEditing('discount', event.target.value)} /></div>
                <div><label className="f" htmlFor="edit-tax">GST %</label><input id="edit-tax" type="number" min="0" step="0.01" value={editing.tax_percent} onChange={(event) => updateEditing('tax_percent', event.target.value)} /></div>
              </div>
              <div className="totals" style={{ marginTop: 12 }}>
                <div><span>Subtotal</span><span>{m(editSubtotal)}</span></div>
                {editDiscount > 0 && <div><span>Discount</span><span>- {m(editDiscount)}</span></div>}
                {editTaxPercent > 0 && <div><span>GST ({editTaxPercent}%)</span><span>{m(editTaxAmount)}</span></div>}
                <div className="grand"><span>Total</span><span>{m(editTotal)}</span></div>
              </div>
            </div>

            <div className="full">
              <label className="f">Payment method</label>
              <div className="pay-opts">
                {PAYMENT_METHODS.map((method) => (
                  <button key={method} className={editing.payment_method === method ? 'on' : ''} onClick={() => updateEditing('payment_method', method)}>{method}</button>
                ))}
              </div>
            </div>
            <div><label className="f" htmlFor="edit-bill-status">Status</label>
              <select id="edit-bill-status" value={editing.status} onChange={(event) => updateEditing('status', event.target.value)}>
                <option>Paid</option><option>Pending</option>
              </select>
            </div>
            <div className="full"><label className="f" htmlFor="edit-bill-notes">Notes</label><textarea id="edit-bill-notes" value={editing.notes || ''} onChange={(event) => updateEditing('notes', event.target.value)} /></div>
          </div>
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
