
import { APP_BASE_PATH } from './basePath.js';

async function req(method, url, body) {
  window.dispatchEvent(new Event('app:request-start'));
  try {
    const res = await fetch(`${APP_BASE_PATH}/api${url}`, {
      method,
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      if (res.status === 401 && !url.startsWith('/auth/')) {
        window.dispatchEvent(new Event('auth:expired'));
      }
      const error = new Error(data.error || data.message || `Request failed (${res.status})`);
      error.status = res.status;
      throw error;
    }

    return data;
  } finally {
    window.dispatchEvent(new Event('app:request-finish'));
  }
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
  auth: {
    me: () => req('GET', '/auth/me'),
    login: (email, password) => req('POST', '/auth/login', { email, password }),
    logout: () => req('POST', '/auth/logout'),
  },

  users: () => req('GET', '/users'),
  addUser: (body) => req('POST', '/users', body),
  updateUser: (id, body) => req('PATCH', `/users/${id}`, body),

  settings: () => req('GET', '/settings'),
  saveSettings: (b) => req('PUT', '/settings', b),

  services: (all) => req('GET', '/services' + (all ? '?all=1' : '')),
  addService: (b) => req('POST', '/services', b),
  updateService: (id, b) => req('PUT', `/services/${id}`, b),
  deleteService: (id) => req('DELETE', `/services/${id}`),

  accessories: (all) => req('GET', '/accessories' + (all ? '?all=1' : '')),
  addAccessory: (b) => req('POST', '/accessories', b),
  updateAccessory: (id, b) => req('PUT', `/accessories/${id}`, b),
  accessorySales: (filters) => req('GET', '/accessory-sales' + qs(filters)),
  accessorySale: (id) => req('GET', `/accessory-sales/${id}`),
  addAccessorySale: (b) => req('POST', '/accessory-sales', b),
  updateAccessorySale: (id, b) => req('PUT', `/accessory-sales/${id}`, b),

  bills: (f) => req('GET', '/bills' + qs(f)),
  bill: (id) => req('GET', `/bills/${id}`),
  addBill: (b) => req('POST', '/bills', b),
  updateBill: (id, b) => req('PUT', `/bills/${id}`, b),
  updateBillStatus: (id, b) => req('PATCH', `/bills/${id}/status`, b),
  deleteBill: (id) => req('DELETE', `/bills/${id}`),

  enquiries: (f) => req('GET', '/enquiries' + qs(f)),
  updateEnquiryStatus: (id, status) => req('PATCH', `/enquiries/${id}/status`, { status }),

  bookings: (f) => req('GET', '/bookings' + qs(f)),
  updateBookingStatus: (id, status) => req('PATCH', `/bookings/${id}/status`, { status }),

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
