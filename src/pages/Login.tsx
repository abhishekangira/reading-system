import { useState } from 'react';
import { supabase } from '../lib/storage';

export function Login() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [error, setError] = useState<string>();

  return (
    <div className="login">
      <div className="login-card">
        <p className="brand">Reading Room</p>
        <h1>Sign in</h1>
        {state === 'sent' ? (
          <p className="lede">Check {email} for a sign-in link. You can close this tab; the link opens the app.</p>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setState('sending');
              const { error } = await supabase!.auth.signInWithOtp({
                email: email.trim(),
                options: { emailRedirectTo: location.origin + location.pathname },
              });
              if (error) {
                setError(error.message);
                setState('error');
              } else setState('sent');
            }}
          >
            <label className="field">
              <span>Email</span>
              <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <button className="btn primary wide" disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : 'Email me a sign-in link'}
            </button>
            {state === 'error' && <p className="small error-text">{error}</p>}
          </form>
        )}
      </div>
    </div>
  );
}
