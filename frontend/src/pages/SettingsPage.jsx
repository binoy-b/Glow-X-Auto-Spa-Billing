import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../api';
import { Toast, useToast } from '../components/ui.jsx';
import { useSettings } from '../settings.jsx';

const FIELDS = [
  ['business_name', 'Business name'],
  ['tagline', 'Tagline'],
  ['address', 'Address', true],
  ['phone', 'Phone'],
  ['email', 'Email'],
  ['gstin', 'GSTIN (optional)'],
  ['tax_percent', 'Default GST % on bills'],
  ['currency', 'Currency symbol'],
  ['invoice_footer', 'Invoice footer message', true],
];

export default function SettingsPage() {
  const { settings, reload } = useSettings();
  const [form, setForm] = useState(settings);
  const [toast, showToast] = useToast();
  useEffect(() => setForm(settings), [settings]);

  async function save() {
    try {
      await api.saveSettings(form);
      await reload();
      showToast('Settings saved');
    } catch (e) { showToast(e.message, true); }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Settings</h1><p>These details appear on every invoice you print.</p></div>
        <button className="btn primary" onClick={save}><Save size={16} /> Save settings</button>
      </div>
      <div className="card card-pad" style={{ maxWidth: 780 }}>
        <div className="form-grid">
          {FIELDS.map(([k, label, full]) => (
            <div key={k} className={full ? 'full' : ''}>
              <label className="f">{label}</label>
              {full ? <textarea value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /> :
                <input value={form[k] || ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />}
            </div>
          ))}
        </div>
      </div>
      <Toast toast={toast} />
    </>
  );
}
