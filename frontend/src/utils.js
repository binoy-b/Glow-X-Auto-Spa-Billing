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
const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h12',
});
export const fmtDateTime = (value) => {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = Object.fromEntries(dateTimeFormatter.formatToParts(date).map(({ type, value: part }) => [type, part]));
  return `${parts.day} ${parts.month} ${parts.year} ${parts.hour}:${parts.minute} ${parts.dayPeriod.toUpperCase()}`;
};
export const fmtDateTimeFromParts = (dateValue, timeValue) => {
  const match = String(timeValue || '').match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!dateValue || !match) return fmtDate(dateValue);
  const date = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(date.getTime())) return '';
  const hour = Number(match[1]) % 12 + (match[3].toUpperCase() === 'PM' ? 12 : 0);
  date.setHours(hour, Number(match[2]), 0, 0);
  return fmtDateTime(date);
};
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
