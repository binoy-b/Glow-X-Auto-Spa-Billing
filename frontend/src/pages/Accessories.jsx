import { useCallback, useEffect, useState } from 'react';
import { Package, Pencil, Plus } from 'lucide-react';
import { api } from '../api';
import { Empty, FieldError, Modal, Toast, useToast } from '../components/ui.jsx';
import { useSettings } from '../settings.jsx';
import { money } from '../utils';

const blank = () => ({
  name: '', sku: '', category: 'Accessories', description: '',
  price: '', cost: '', stock: '', active: true,
});

export default function Accessories() {
  const { settings } = useSettings();
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, showToast] = useToast();
  const m = (value) => money(value, settings.currency || '₹');

  const load = useCallback(async () => {
    try {
      setRows(await api.accessories(true));
      setLoadError('');
      return true;
    } catch (error) {
      setLoadError(error.message);
      return false;
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  function set(field) {
    return (event) => {
      setEdit((current) => ({ ...current, [field]: event.target.value }));
      setFieldErrors((current) => ({ ...current, [field]: '' }));
    };
  }

  async function save() {
    const name = edit.name.trim();
    const category = edit.category.trim();
    const price = Number(edit.price);
    const cost = Number(edit.cost);
    const stock = Number(edit.stock);
    const errors = {};
    if (!name) errors.name = 'Item name is required';
    if (!category) errors.category = 'Category is required';
    if (edit.price === '' || edit.price === null || edit.price === undefined) errors.price = 'Selling price is required';
    else if (!Number.isFinite(price) || price < 0) errors.price = 'Enter a valid selling price';
    if (edit.stock === '' || edit.stock === null || edit.stock === undefined) errors.stock = 'Stock quantity is required';
    else if (!Number.isInteger(stock) || stock < 0) errors.stock = 'Enter a whole number equal to or greater than 0';
    if (edit.cost === '' || edit.cost === null || edit.cost === undefined) errors.cost = 'Cost price is required';
    else if (!Number.isFinite(cost) || cost < 0) errors.cost = 'Enter a valid cost price';
    if (Object.keys(errors).length) {
      setFieldErrors(errors);
      return;
    }

    setSaving(true);
    setFieldErrors({});
    try {
      const body = { ...edit, name, category, price, cost, stock };
      if (edit.id) await api.updateAccessory(edit.id, body);
      else await api.addAccessory(body);
      setEdit(null);
      const refreshed = await load();
      showToast(refreshed ? 'Accessory saved' : 'Accessory saved, but inventory could not be refreshed', !refreshed);
    } catch (error) {
      showToast(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Accessories inventory</h1><p>Add products, update prices, and keep stock counts current.</p></div>
        <button className="btn primary" onClick={() => { setFieldErrors({}); setEdit(blank()); }}><Plus size={16} /> Add accessory</button>
      </div>

      <div className="card">
        {loadError ? <div className="card-pad auth-error" role="alert">
          Could not load accessories: {loadError}
          <button className="btn sm" style={{ marginLeft: 10 }} onClick={load}>Try again</button>
        </div> : <div className="table-wrap">
          {rows.length === 0 ? <Empty icon={Package} text="No accessories added yet" /> : (
            <table>
              <thead><tr><th>Item</th><th>SKU</th><th>Category</th><th className="num">Selling price</th><th className="num">In stock</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((item) => (
                  <tr key={item.id} style={{ opacity: item.active ? 1 : 0.55 }}>
                    <td><b>{item.name}</b>{item.description && <div style={{ color: 'var(--muted)', fontSize: 12 }}>{item.description}</div>}</td>
                    <td className="mono">{item.sku || '—'}</td>
                    <td>{item.category}</td>
                    <td className="num"><b>{m(item.price)}</b></td>
                    <td className="num"><span className={'badge ' + (item.stock > 0 ? 'b-green' : 'b-red')}>{item.stock}</span></td>
                    <td><span className={'badge ' + (item.active ? 'b-green' : 'b-gray')}>{item.active ? 'Active' : 'Hidden'}</span></td>
                    <td className="num">
                      <button className="btn icon sm" aria-label={`Edit ${item.name}`}
                        onClick={() => { setFieldErrors({}); setEdit({ ...item }); }}><Pencil size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>}
      </div>

      {edit && (
        <Modal title={edit.id ? 'Edit accessory' : 'Add accessory'} onClose={() => { setEdit(null); setFieldErrors({}); }}
          footer={<><button className="btn" disabled={saving} onClick={() => setEdit(null)}>Cancel</button>
            <button className="btn primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save accessory'}</button></>}>
          <div className="form-grid">
            <div className="full"><label className="f" htmlFor="accessory-name">Item name</label><input id="accessory-name" autoFocus required value={edit.name}
              className={fieldErrors.name ? 'input-error' : ''} aria-invalid={!!fieldErrors.name}
              aria-describedby={fieldErrors.name ? 'accessory-name-error' : undefined} onChange={set('name')} />
              <FieldError id="accessory-name-error">{fieldErrors.name}</FieldError></div>
            <div><label className="f">SKU / barcode</label><input value={edit.sku || ''} onChange={set('sku')} /></div>
            <div><label className="f" htmlFor="accessory-category">Category</label><input id="accessory-category" required value={edit.category}
              className={fieldErrors.category ? 'input-error' : ''} aria-invalid={!!fieldErrors.category}
              aria-describedby={fieldErrors.category ? 'accessory-category-error' : undefined} onChange={set('category')} />
              <FieldError id="accessory-category-error">{fieldErrors.category}</FieldError></div>
            <div><label className="f" htmlFor="accessory-price">Selling price ({settings.currency || '₹'})</label><input id="accessory-price" type="number" min="0" step="0.01" required value={edit.price}
              className={fieldErrors.price ? 'input-error' : ''} aria-invalid={!!fieldErrors.price}
              aria-describedby={fieldErrors.price ? 'accessory-price-error' : undefined} onChange={set('price')} />
              <FieldError id="accessory-price-error">{fieldErrors.price}</FieldError></div>
            <div><label className="f" htmlFor="accessory-cost">Cost price ({settings.currency || '₹'})</label><input id="accessory-cost" type="number" min="0" step="0.01" required value={edit.cost}
              className={fieldErrors.cost ? 'input-error' : ''} aria-invalid={!!fieldErrors.cost}
              aria-describedby={fieldErrors.cost ? 'accessory-cost-error' : undefined} onChange={set('cost')} />
              <FieldError id="accessory-cost-error">{fieldErrors.cost}</FieldError></div>
            <div><label className="f" htmlFor="accessory-stock">Stock quantity</label><input id="accessory-stock" type="number" min="0" step="1" required value={edit.stock}
              className={fieldErrors.stock ? 'input-error' : ''} aria-invalid={!!fieldErrors.stock}
              aria-describedby={fieldErrors.stock ? 'accessory-stock-error' : undefined} onChange={set('stock')} />
              <FieldError id="accessory-stock-error">{fieldErrors.stock}</FieldError></div>
            <div><label className="f">Availability</label><select value={edit.active ? 'active' : 'hidden'} onChange={(event) => setEdit({ ...edit, active: event.target.value === 'active' })}>
              <option value="active">Available for sale</option><option value="hidden">Not available for sale</option>
            </select></div>
            <div className="full"><label className="f">Details</label><textarea value={edit.description || ''} onChange={set('description')} /></div>
          </div>
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
