import { useCallback, useEffect, useState } from 'react';
import { Eye, MessageSquareText, Search } from 'lucide-react';
import { api } from '../api';
import { Empty, Modal, Toast, useToast } from '../components/ui.jsx';
import { fmtDateTime } from '../utils';

const STATUSES = ['New', 'Contacted', 'Resolved'];

export default function Enquiries() {
  const [toast, showToast] = useToast();
  const [filters, setFilters] = useState({ q: '', status: '' });
  const [rows, setRows] = useState([]);
  const [view, setView] = useState(null);

  const load = useCallback(() => {
    api.enquiries(filters).then(setRows).catch((error) => showToast(error.message, true));
  }, [filters, showToast]);
  useEffect(() => { load(); }, [load]);

  async function updateStatus(enquiry, status) {
    try {
      const updated = await api.updateEnquiryStatus(enquiry.id, status);
      setRows((current) => current.map((row) => row.id === updated.id ? updated : row));
      if (view?.id === updated.id) setView(updated);
      showToast('Enquiry status updated');
    } catch (error) {
      showToast(error.message, true);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Enquiries</h1><p>{rows.length} website enquiries</p></div>
      </div>

      <div className="card card-pad mb">
        <div className="filters">
          <div className="search" style={{ flex: 1, minWidth: 220 }}>
            <Search size={17} />
            <input aria-label="Search enquiries" placeholder="Search name, phone, or email…" value={filters.q}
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
          {rows.length === 0 ? <Empty icon={MessageSquareText} text="No enquiries match these filters" /> : (
            <table>
              <thead><tr><th>Received Date & Time</th><th>Name</th><th>Phone</th><th>Subject</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((enquiry) => (
                  <tr key={enquiry.id}>
                    <td>{fmtDateTime(enquiry.createdAt) || '—'}</td>
                    <td><b>{enquiry.name}</b></td>
                    <td>{enquiry.phone}</td>
                    <td>{enquiry.subject}</td>
                    <td>
                      <select aria-label={`Status for ${enquiry.name}`} value={enquiry.status}
                        onChange={(event) => updateStatus(enquiry, event.target.value)}>
                        {STATUSES.map((status) => <option key={status}>{status}</option>)}
                      </select>
                    </td>
                    <td className="num">
                      <button className="btn icon sm" title="View enquiry" aria-label={`View enquiry from ${enquiry.name}`}
                        onClick={() => setView(enquiry)}><Eye size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {view && (
        <Modal title="Website enquiry" onClose={() => setView(null)}>
          <div className="form-grid">
            <div><label className="f">Name</label><p>{view.name}</p></div>
            <div><label className="f">Phone</label><p>{view.phone}</p></div>
            <div className="full"><label className="f">Email</label><p>{view.email || 'Not provided'}</p></div>
            <div className="full"><label className="f">Subject</label><p>{view.subject}</p></div>
            <div className="full"><label className="f">Message</label><p style={{ whiteSpace: 'pre-wrap' }}>{view.message}</p></div>
            <div className="full"><label className="f">Received</label><p>{fmtDateTime(view.createdAt) || '—'}</p></div>
          </div>
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
