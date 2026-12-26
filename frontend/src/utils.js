export const todayStr = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const monthStr = () => todayStr().slice(0, 7);
export const addDays = (dateStr, n) => {
  const d = new Date(dateStr + 'T00:00:00');
  d.setDate(d.getDate() + n);
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const money = (n, cur = '₹') =>
  cur + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
export const fmtDate = (s) =>
  s ? new Date(s + 'T00:00:00').toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
export const fmtMonth = (s) =>
  new Date(s + '-01T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

export const EXPENSE_CATEGORIES = [
  'Supplies', 'Water', 'Electricity', 'Salary', 'Rent', 'Maintenance', 'Equipment', 'Fuel', 'Marketing', 'Other',
];
export const PAYMENT_METHODS = ['Cash', 'UPI', 'Card'];
export const VEHICLE_TYPES = ['Hatchback', 'Sedan', 'SUV', 'MUV', 'Luxury', 'Bike', 'Other'];

export function downloadCSV(filename, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = rows.map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
