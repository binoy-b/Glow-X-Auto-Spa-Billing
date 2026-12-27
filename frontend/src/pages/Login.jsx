import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { LogIn } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { Logo } from '../components/Logo.jsx';
import { FieldError, PasswordInput } from '../components/ui.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  function updateField(field, value) {
    if (field === 'email') setEmail(value);
    else setPassword(value);
    setFieldErrors((current) => ({ ...current, [field]: '' }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    const errors = {};
    if (!email.trim()) errors.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) errors.email = 'Enter a valid email address';
    if (!password) errors.password = 'Password is required';
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setSubmitting(true);
    setError('');
    try {
      await login(email.trim(), password);
      navigate('/', { replace: true });
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <form className="card auth-card" onSubmit={submit} noValidate>
        <Logo />
        <h1>Sign in</h1>
        <p>Sign in to access Glow X Auto Spa management.</p>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <div>
          <label className="f" htmlFor="login-email">Email</label>
          <input id="login-email" type="email" autoComplete="username" required value={email}
            className={fieldErrors.email ? 'input-error' : ''} aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
            onChange={(event) => updateField('email', event.target.value)} />
          <FieldError id="login-email-error">{fieldErrors.email}</FieldError>
        </div>
        <div>
          <label className="f" htmlFor="login-password">Password</label>
          <PasswordInput id="login-password" autoComplete="current-password" maxLength={256} required value={password}
            className={fieldErrors.password ? 'input-error' : ''} aria-invalid={!!fieldErrors.password}
            aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
            onChange={(event) => updateField('password', event.target.value)} />
          <FieldError id="login-password-error">{fieldErrors.password}</FieldError>
        </div>
        <button className="btn primary" type="submit" disabled={submitting}>
          <LogIn size={16} /> {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </main>
  );
}
