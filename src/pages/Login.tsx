import { useState } from 'react';
import { supabase } from '../lib/storage';

/**
 * Email sign-in. The email carries both a link and a 6-digit code; the code matters for the
 * installed app on iPhone, where tapping the link opens Safari instead of the app.
 */
export function Login() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const sendEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error } = await supabase!.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: location.origin + location.pathname },
    });
    setBusy(false);
    if (error) setError(error.message);
    else setStep('code');
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(undefined);
    const { error } = await supabase!.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setError(error.message);
  };

  return (
    <div className="login">
      <div className="login-card">
        <p className="brand">Reading Room</p>
        <h1>Sign in</h1>
        {step === 'email' ? (
          <form onSubmit={sendEmail}>
            <label className="field">
              <span>Email</span>
              <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button className="btn primary wide" disabled={busy}>
              {busy ? 'Sending…' : 'Email me a sign-in link'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode}>
            <p className="lede">Check {email}. Tap the link in the email, or type its code here.</p>
            <label className="field">
              <span>Code from the email</span>
              <input
                id="login-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                maxLength={10}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              />
            </label>
            <button className="btn primary wide" disabled={busy || code.length < 6}>
              {busy ? 'Checking…' : 'Sign in'}
            </button>
            <button type="button" className="link-btn small" onClick={() => setStep('email')}>
              Use a different email
            </button>
          </form>
        )}
        {error && <p className="small error-text">{error}</p>}
      </div>
    </div>
  );
}
