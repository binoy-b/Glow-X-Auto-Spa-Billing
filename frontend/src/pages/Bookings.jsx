import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck2, Eye, Search } from 'lucide-react';
import { api } from '../api';
import { Empty, Modal, Toast, useToast } from '../components/ui.jsx';
import { fmtDateTime, fmtDateTimeFromParts } from '../utils';

const STATUSES = ['New', 'Confirmed', 'Completed', 'Cancelled'];

export default function Bookings() {
  const [toast, showToast] = useToast();
  const [filters, setFilters] = useState({ q: '', status: '' });
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);

  const load = useCallback(() => {
    api.bookings(filters).then(setRows).catch((error) => showToast(error.message, true));
  }, [filters, showToast]);
  useEffect(() => { load(); }, [load]);

  async function updateStatus(booking, status) {
    try {
      const updated = await api.updateBookingStatus(booking.id, status);
      setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
      if (view?.id === updated.id) setView(updated);
      showToast('Booking status updated');
    } catch (error) {
      showToast(error.message, true);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Bookings</h1><p>{rows.length} website pre-bookings</p></div>
      </div>

      <div className="card card-pad mb">
        <div className="filters">
          <div className="search" style={{ flex: 1, minWidth: 220 }}>
            <Search size={17} />
            <input aria-label="Search bookings" placeholder="Search name, phone, or email…" value={filters.q}
              onChange={(event) => setFilters({ ...filters, q: event.target.value })} />
          </div>
          <select aria-label="Filter by status" value={filters.status}
            onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
            <option value="">All statuses</option>
            {STATUSES.map((status) => <option key={status}>{status}</option>)}
          </select>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          {rows.length === 0 ? <Empty icon={CalendarCheck2} text="No bookings match these filters" /> : (
            <table>
              <thead><tr><th>Date & time</th><th>Customer</th><th>Vehicle</th><th>Service</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((booking) => (
                  <tr key={booking.id}>
                    <td>{fmtDateTimeFromParts(booking.booking_date, booking.time_slot) || '—'}</td>
                    <td><b>{booking.name}</b><div style={{ color: 'var(--muted)', fontSize: 12 }}>{booking.phone}</div></td>
                    <td>{booking.vehicle}</td>
                    <td>{booking.service}</td>
                    <td>
                      <select aria-label={`Status for ${booking.name}`} value={booking.status}
                        onChange={(event) => updateStatus(booking, event.target.value)}>
                        {STATUSES.map((status) => <option key={status}>{status}</option>)}
                      </select>
                    </td>
                    <td className="num">
                      <button className="btn icon sm" title="View booking" aria-label={`View booking for ${booking.name}`}
                        onClick={() => setView(booking)}><Eye size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {view && (
        <Modal title="Website pre-booking" onClose={() => setView(null)}>
          <div className="form-grid">
            <div><label className="f">Name</label><p>{view.name}</p></div>
            <div><label className="f">Phone</label><p>{view.phone}</p></div>
            <div className="full"><label className="f">Email</label><p>{view.email || 'Not provided'}</p></div>
            <div><label className="f">Vehicle</label><p>{view.vehicle}</p></div>
            <div><label className="f">Service</label><p>{view.service}</p></div>
            <div><label className="f">Appointment</label><p>{fmtDateTimeFromParts(view.booking_date, view.time_slot) || '—'}</p></div>
            <div><label className="f">Status</label><p>{view.status}</p></div>
            <div className="full"><label className="f">Notes</label><p style={{ whiteSpace: 'pre-wrap' }}>{view.notes || 'None'}</p></div>
            <div className="full"><label className="f">Received</label><p>{fmtDateTime(view.createdAt) || '—'}</p></div>
          </div>
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
