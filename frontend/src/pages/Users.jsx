import { useCallback, useEffect, useState } from 'react';
import { KeyRound, UserPlus, Users as UsersIcon } from 'lucide-react';
import { api } from '../api';
import { Modal, Empty, FieldError, Toast, useToast } from '../components/ui.jsx';
import { useAuth } from '../auth.jsx';

export default function Users() {
  const { user: currentUser } = useAuth();
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ email: '', password: '', role: 'staff' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetPasswordError, setResetPasswordError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, showToast] = useToast();

  const load = useCallback(async () => {
    try {
      setRows(await api.users());
    } catch (error) {
      showToast(error.message, true);
    }
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  async function createUser(event) {
    event.preventDefault();
    const errors = {};
    if (!form.email.trim()) errors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Enter a valid email address';
    if (!form.password) errors.password = 'Password is required';
    else if (form.password.length < 12) errors.password = 'Password must be at least 12 characters';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSaving(true);
    try {
      await api.addUser(form);
      setForm({ email: '', password: '', role: 'staff' });
      setFieldErrors({});
      await load();
      showToast('User created. Share the temporary password securely.');
    } catch (error) {
      showToast(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  async function updateUser(user, changes, successMessage) {
    try {
      await api.updateUser(user.id, changes);
      await load();
      showToast(successMessage);
    } catch (error) {
      showToast(error.message, true);
    }
  }

  async function resetPassword(event) {
    event.preventDefault();
    if (!resetTarget) return;
    if (!newPassword) {
      setResetPasswordError('Password is required');
      return;
    }
    if (newPassword.length < 12) {
      setResetPasswordError('Password must be at least 12 characters');
      return;
    }
    setSaving(true);
    try {
      await api.updateUser(resetTarget.id, { password: newPassword });
      setResetTarget(null);
      setNewPassword('');
      setResetPasswordError('');
      showToast('Password reset');
    } catch (error) {
      showToast(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="page-head">
        <div><h1>Users</h1><p>Create staff accounts and manage access to billing.</p></div>
      </div>

      <form className="card card-pad mb" onSubmit={createUser} noValidate>
        <h3 style={{ marginBottom: 14 }}>Add user</h3>
        <div className="form-grid">
          <div>
            <label className="f" htmlFor="new-user-email">Email</label>
            <input id="new-user-email" type="email" autoComplete="off" required value={form.email}
              className={fieldErrors.email ? 'input-error' : ''} aria-invalid={!!fieldErrors.email}
              aria-describedby={fieldErrors.email ? 'new-user-email-error' : undefined}
              onChange={(event) => { setForm({ ...form, email: event.target.value }); setFieldErrors({ ...fieldErrors, email: '' }); }} />
            <FieldError id="new-user-email-error">{fieldErrors.email}</FieldError>
          </div>
          <div>
            <label className="f" htmlFor="new-user-password">Temporary password (12+ characters)</label>
            <input id="new-user-password" type="password" autoComplete="new-password" minLength={12} maxLength={256} required value={form.password}
              className={fieldErrors.password ? 'input-error' : ''} aria-invalid={!!fieldErrors.password}
              aria-describedby={fieldErrors.password ? 'new-user-password-error' : undefined}
              onChange={(event) => { setForm({ ...form, password: event.target.value }); setFieldErrors({ ...fieldErrors, password: '' }); }} />
            <FieldError id="new-user-password-error">{fieldErrors.password}</FieldError>
          </div>
          <div>
            <label className="f" htmlFor="new-user-role">Role</label>
            <select id="new-user-role" value={form.role} onChange={(event) => setForm({ ...form, role: event.target.value })}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="user-create-action">
            <button className="btn primary" type="submit" disabled={saving}><UserPlus size={16} /> Create user</button>
          </div>
        </div>
      </form>

      <div className="card">
        <div className="card-head"><h3>Accounts</h3></div>
        <div className="table-wrap">
          {rows.length === 0 ? <Empty icon={UsersIcon} text="No user accounts found" /> : (
            <table>
              <thead><tr><th>Email</th><th>Role</th><th>Status</th><th className="num">Actions</th></tr></thead>
              <tbody>
                {rows.map((user) => (
                  <tr key={user.id}>
                    <td><b>{user.email}</b></td>
                    <td>
                      <select aria-label={`Role for ${user.email}`} value={user.role}
                        disabled={user.id === currentUser.id}
                        onChange={(event) => updateUser(user, { role: event.target.value }, 'Role updated')}>
                        <option value="staff">Staff</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                    <td><span className={'badge ' + (user.active ? 'b-green' : 'b-gray')}>{user.active ? 'Active' : 'Disabled'}</span></td>
                    <td className="num">
                      <div className="row" style={{ justifyContent: 'flex-end', gap: 6, flexWrap: 'nowrap' }}>
                        <button className="btn sm" onClick={() => { setResetTarget(user); setNewPassword(''); }}><KeyRound size={14} /> Reset password</button>
                        <button className="btn sm" disabled={user.id === currentUser.id} onClick={() => updateUser(user, { active: !user.active }, user.active ? 'User disabled' : 'User enabled')}>
                          {user.active ? 'Disable' : 'Enable'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {resetTarget && (
        <Modal title={`Reset password: ${resetTarget.email}`} onClose={() => { setResetTarget(null); setResetPasswordError(''); }}
          footer={<><button className="btn" onClick={() => { setResetTarget(null); setResetPasswordError(''); }}>Cancel</button><button className="btn primary" form="reset-user-password" type="submit" disabled={saving}>Set password</button></>}>
          <form id="reset-user-password" onSubmit={resetPassword} noValidate>
            <label className="f" htmlFor="reset-password">New password (at least 12 characters)</label>
            <input id="reset-password" type="password" autoComplete="new-password" minLength={12} maxLength={256} required value={newPassword}
              className={resetPasswordError ? 'input-error' : ''} aria-invalid={!!resetPasswordError}
              aria-describedby={resetPasswordError ? 'reset-password-error' : undefined}
              onChange={(event) => { setNewPassword(event.target.value); setResetPasswordError(''); }} />
            <FieldError id="reset-password-error">{resetPasswordError}</FieldError>
          </form>
        </Modal>
      )}
      <Toast toast={toast} />
    </>
  );
}
