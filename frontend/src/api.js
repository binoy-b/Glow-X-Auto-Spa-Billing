
const API_BASE_URL = import.meta.env.DEV
  ? ''
  : (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

async function req(method, url, body) {
  const res = await fetch(`${API_BASE_URL}/api${url}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed (${res.status})`);
  }

  return data;
}

const qs = (o = {}) => {
  const p = new URLSearchParams();

  Object.entries(o).forEach(
    ([k, v]) => v !== undefined && v !== '' && v !== null && p.set(k, v)
  );

  const s = p.toString();
  return s ? '?' + s : '';
};

export const api = {
  settings: () => req('GET', '/settings'),
  saveSettings: (b) => req('PUT', '/settings', b),

  services: (all) => req('GET', '/services' + (all ? '?all=1' : '')),
  addService: (b) => req('POST', '/services', b),
  updateService: (id, b) => req('PUT', `/services/${id}`, b),
  deleteService: (id) => req('DELETE', `/services/${id}`),

  bills: (f) => req('GET', '/bills' + qs(f)),
  bill: (id) => req('GET', `/bills/${id}`),
  addBill: (b) => req('POST', '/bills', b),
  updateBillStatus: (id, b) => req('PATCH', `/bills/${id}/status`, b),
  deleteBill: (id) => req('DELETE', `/bills/${id}`),

  expenses: (f) => req('GET', '/expenses' + qs(f)),
  addExpense: (b) => req('POST', '/expenses', b),
  updateExpense: (id, b) => req('PUT', `/expenses/${id}`, b),
  deleteExpense: (id) => req('DELETE', `/expenses/${id}`),

  summary: (f) => req('GET', '/reports/summary' + qs(f)),
  range: (f) => req('GET', '/reports/range' + qs(f)),
  daily: (date) => req('GET', '/reports/daily' + qs({ date })),
  monthly: (month) => req('GET', '/reports/monthly' + qs({ month })),
  yearly: (year) => req('GET', '/reports/yearly' + qs({ year })),
};
