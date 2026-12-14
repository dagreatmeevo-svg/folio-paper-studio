import {ReviewExchange} from './PaperTools';
import { Observatory } from './Observatory';
import React, { useState } from 'react';
import { AlertCircle, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { authenticateAndUnlock, type UnlockedVault } from '../lib/auth';

interface LoginScreenProps {
  onAuthenticated: (vault: UnlockedVault, remember: boolean) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onAuthenticated }) => {
  const [review,setReview]=useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const vault = await authenticateAndUnlock(email, password);
      onAuthenticated(vault, remember);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">{review&&<div className="modal-backdrop"><div className="modal-card"><ReviewExchange close={()=>setReview(false)}/></div></div>}
      <div className="login-art">
        <Observatory />
      </div>
      <div className="login-card">
        <div className="wordmark">
          <img src="./icon.svg" alt="" />
          Folio
        </div>
        <div className="login-heading">
          <h1>Welcome back</h1>
          <p>Sign in to your research workspace.</p>
        </div>

        {error && (
          <div className="error-callout" role="alert">
            <AlertCircle size={16} />
            <div>{error}</div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="login-form">
          <div className="field-group">
            <label htmlFor="login-email">Email address</label>
            <div className="login-input-wrap">
              <Mail size={15} className="login-input-icon" />
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Enter your email"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div className="field-group">
            <label htmlFor="login-password">Password</label>
            <div className="login-input-wrap">
              <Lock size={15} className="login-input-icon" />
              <input
                id="login-password"
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="icon-btn subtle"
                onClick={() => setShowPass((s) => !s)}
                aria-label={showPass ? 'Hide password' : 'Show password'}
              >
                {showPass ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => setRemember(e.target.checked)}
            />
            <span>Keep me signed in on this device</span>
          </label>

          <button type="submit" className="apply-btn login-submit-btn" disabled={loading}>
            {loading ? (
              <>
                <span className="spinner spinner-light" />
                <span>Unlocking Workspace...</span>
              </>
            ) : (
              <>
                <span>Sign in</span>
              </>
            )}
          </button>
        </form>

        <button className="text-action-btn" onClick={()=>setReview(true)}>Review a shared paper</button>
        <p className="login-footnote">
          <ShieldCheck size={16} /> Your vault unlocks on this device.
        </p>
      </div>
    </div>
  );
};
