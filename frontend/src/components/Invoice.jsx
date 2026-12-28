import { useSettings } from '../settings.jsx';
import { money, fmtDate, fmtDateTime } from '../utils';
import { LogoInv } from './Logo.jsx';


export default function Invoice({ bill, receipt = false }) {
  const { settings: s } = useSettings();
  const cur = s.currency || '₹';
  const m = (n) => money(n, cur);
  const isAccessoryBill = bill.bill_type === 'accessory';
  return (
    <div className={'invoice' + (receipt ? ' receipt' : '')}>
      <div className="inv-head">
        <div>
          {/* <LogoInv /> */}
          <h2>
            {s.business_name === 'Glow X Auto Spa'
              ? <>Glow <span className="invoice-brand-x">X</span> Auto Spa</>
              : s.business_name}
          </h2>
          <div className="tag">{s.tagline}</div>
          <div className="tag">{s.address}</div>
          {(s.phone || s.email) && <div className="tag">{[s.phone, s.email].filter(Boolean).join(' • ')}</div>}
          {s.gstin && <div className="tag">GSTIN: {s.gstin}</div>}
        </div>
        <div className="meta">
          <b>{isAccessoryBill ? 'ACCESSORY INVOICE' : 'INVOICE'}</b>
          <div className="mono">{bill.bill_no}</div>
          <div>{fmtDateTime(bill.createdAt) || fmtDate(bill.bill_date)}</div>
          <div className={'paid-stamp' + (bill.status !== 'Paid' ? ' pending' : '')}>{bill.status.toUpperCase()}</div>
        </div>
      </div>

      <div className="cust">
        <div>
          <div style={{ color: '#777', fontSize: 11 }}>BILLED TO</div>
          <b>{bill.customer_name || 'Walk-in Customer'}</b>
          {bill.customer_phone && <div>{bill.customer_phone}</div>}
        </div>
        {!isAccessoryBill && <div style={{ textAlign: receipt ? 'left' : 'right' }}>
          <div style={{ color: '#777', fontSize: 11 }}>VEHICLE</div>
          <b>{bill.vehicle_no || '—'}</b>
          {bill.vehicle_type && <div>{bill.vehicle_type}</div>}
        </div>}
      </div>

      <table>
        <thead>
          <tr><th>{isAccessoryBill ? 'Product' : 'Service'}</th><th className="num">Rate</th><th className="num">Qty</th><th className="num">Amount</th></tr>
        </thead>
        <tbody>
          {bill.items.map((i) => (
            <tr key={i.id ?? `${i.product_id || ''}-${i.name}`}>
              <td>{i.name}</td>
              <td className="num">{m(i.price)}</td>
              <td className="num">{i.qty}</td>
              <td className="num">{m(i.amount ?? i.price * i.qty)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="inv-totals">
        <div><span>Subtotal</span><span>{m(bill.subtotal)}</span></div>
        {bill.discount > 0 && <div><span>Discount</span><span>- {m(bill.discount)}</span></div>}
        {bill.tax_percent > 0 && <div><span>GST ({bill.tax_percent}%)</span><span>{m(bill.tax_amount)}</span></div>}
        <div className="grand"><span>Total</span><span>{m(bill.total)}</span></div>
        <div style={{ fontSize: 12, color: '#555' }}><span>Paid via</span><span>{bill.payment_method}</span></div>
      </div>

      {bill.notes && <div style={{ marginTop: 12, fontSize: 12.5 }}><b>Notes:</b> {bill.notes}</div>}
      <div className="inv-foot">{s.invoice_footer}</div>
    </div>
  );
}
