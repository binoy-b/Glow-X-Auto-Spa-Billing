import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, Wrench } from 'lucide-react';
import { api } from '../api';
import { Empty, Modal, Toast, useToast } from '../components/ui.jsx';
import { useSettings } from '../settings.jsx';
import { money } from '../utils';

const CATS = ['Wash', 'Interior', 'Detailing', 'Coating', 'Package', 'Other'];

export default function Services() {
  const { settings } = useSettings();
  const m = (n) => money(n, settings.currency || '₹');
  const [toast, showToast] = useToast();
  const [rows, setRows] = useState([]);
  const [edit, setEdit] = useState(null);

  const load = useCallback(() => api.services(true).then(setRows), []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    try {
      if (!edit.name.trim()) return showToast('Service name is required', true);
      const body = { ...edit, price: Number(edit.price) || 0 };
      if (edit.id) await api.updateService(edit.id, body); else await api.addService(body);
      setEdit(null); load(); showToast('Service saved');
    } catch (e) { showToast(e.message, true); }
  }
  async function toggle(s) {
    await api.updateService(s.id, { ...s, active: !s.active });
    load();
  }
  async function remove(s) {
    if (!confirm(`Remove "${s.name}"? Past bills keep their history.`)) return;
    await api.deleteService(s.id); load(); showToast('Service removed');
  }
  const set = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });

  return (
    <>
      <div className="page-head">
        <div><h1>Services & Prices</h1><p>Manage what you offer. Changes apply to new bills only.</p></div>
        <button className="btn primary" onClick={() => setEdit({ name: '', category: 'Wash', price: '', active: 1 })}><Plus size={16} /> Add service</button>
      </div>

      <div className="card">
        <div className="table-wrap">
          {rows.length === 0 ? <Empty icon={Wrench} text="No services yet" /> : (
            <table>
              <thead><tr><th>Service</th><th>Category</th><th className="num">Price</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id} style={{ opacity: s.active ? 1 : 0.5 }}>
                    <td><b>{s.name}</b></td>
                    <td><span className="badge b-cyan">{s.category}</span></td>
                    <td className="num"><b>{m(s.price)}</b></td>
                    <td><button className={'badge ' + (s.active ? 'b-green' : 'b-gray')} style={{ border: 0, cursor: 'pointer' }} onClick={() => toggle(s)}>{s.active ? 'Active' : 'Hidden'}</button></td>
                    <td className="num">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                        <button className="btn icon sm" onClick={() => setEdit({ ...s })}><Pencil size={14} /></button>
                        <button className="btn icon sm danger" onClick={() => remove(s)}><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {edit && (
        <Modal title={edit.id ? 'Edit service' : 'Add service'} onClose={() => setEdit(null)}
          footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn primary" onClick={save}>Save</button></>}>
          <div className="form-grid">
            <div className="full"><label className="f">Service name</label><input autoFocus value={edit.name} onChange={set('name')} /></div>
            <div><label className="f">Category</label><select value={edit.category} onChange={set('category')}>{CATS.map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="f">Price ({settings.currency || '₹'})</label><input type="number" min="0" value={edit.price} onChange={set('price')} /></div>
          </div>
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
