import { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck, AlertTriangle, Waves, RotateCcw } from 'lucide-react';
import type { SessionRecord } from '../types/payment';
import {
  authenticateStaff,
  DEMO_STAFF_ACCOUNTS,
  getRateLimitStatus,
  MAX_LOGIN_ATTEMPTS,
  resetAllRateLimits,
} from '../lib/auth';

interface LoginViewProps {
  onLoginSuccess: (session: SessionRecord) => void;
  sessionNotice: string | null;
}

export function LoginView({ onLoginSuccess, sessionNotice }: LoginViewProps) {
  const [identifier, setIdentifier] = useState(DEMO_STAFF_ACCOUNTS[0].email);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [rateStatus, setRateStatus] = useState(() => getRateLimitStatus(DEMO_STAFF_ACCOUNTS[0].email));

  // Refresh lockout countdown every second while locked
  useEffect(() => {
    const sync = () => setRateStatus(getRateLimitStatus(identifier));
    sync();
    const timer = window.setInterval(sync, 500);
    return () => window.clearInterval(timer);
  }, [identifier]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const result = await authenticateStaff(identifier, password);
      if (result.ok) {
        onLoginSuccess(result.session);
      } else {
        setErrorMsg(result.message);
        setRateStatus(getRateLimitStatus(identifier));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickFill = (email: string, passcode: string) => {
    setIdentifier(email);
    setPassword(passcode);
    setErrorMsg(null);
  };

  const handleResetLockout = () => {
    resetAllRateLimits();
    setErrorMsg(null);
    setRateStatus(getRateLimitStatus(identifier));
  };

  const lockSeconds = Math.ceil(rateStatus.remainingMs / 1000);

  return (
    <div className="login-shell">
      <div className="login-grid">
        <section className="login-card" aria-labelledby="login-heading">
          <div className="brand-lockup">
            <div className="brand-mark" aria-hidden="true">
              <Waves size={20} />
            </div>
            <div>
              <span className="brand-name">TidePay</span>
              <span className="brand-sub">Payment Collection Console</span>
            </div>
          </div>

          <div className="login-card__intro">
            <h1 id="login-heading">Staff sign in</h1>
            <p>
              Sign in with one of the authorized staff accounts. Sessions expire automatically after
              inactivity, and repeated failed attempts trigger rate-limit protection.
            </p>
          </div>

          {sessionNotice && (
            <div className="alert alert--info" role="status">
              <ShieldCheck size={16} aria-hidden="true" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {rateStatus.isLocked && (
            <div className="alert alert--danger" role="alert">
              <Lock size={16} aria-hidden="true" />
              <div className="alert__content">
                <strong>Login temporarily rate-limited</strong>
                <span>
                  Too many failed attempts ({MAX_LOGIN_ATTEMPTS}/{MAX_LOGIN_ATTEMPTS}). Unlocks in{' '}
                  <strong className="tabular-nums">{lockSeconds}s</strong>.
                </span>
              </div>
              <button
                type="button"
                className="btn-link"
                onClick={handleResetLockout}
                title="Clear demo rate-limit state"
              >
                <RotateCcw size={14} /> Reset
              </button>
            </div>
          )}

          {errorMsg && !rateStatus.isLocked && (
            <div className="alert alert--danger" role="alert">
              <AlertTriangle size={16} aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form className="stack-form" onSubmit={(e) => void handleSubmit(e)}>
            <div className="field">
              <label htmlFor="staff-identifier">Staff email or username</label>
              <span id="staff-id-hint" className="field__hint">
                Use your @tidepay.demo staff email or username
              </span>
              <input
                id="staff-identifier"
                name="username"
                type="text"
                required
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                enterKeyHint="next"
                aria-describedby="staff-id-hint"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                disabled={rateStatus.isLocked}
              />
            </div>

            <div className="field">
              <label htmlFor="staff-password">Password</label>
              <div className="password-wrap">
                <input
                  id="staff-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  enterKeyHint="done"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={rateStatus.isLocked}
                  placeholder="Enter staff password"
                />
                <button
                  type="button"
                  className="password-toggle"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="login-meta">
              <span className="security-chip">
                <ShieldCheck size={14} aria-hidden="true" />
                Session token + HMAC guard
              </span>
              <span className="attempts-chip tabular-nums">
                {rateStatus.attemptsLeft}/{MAX_LOGIN_ATTEMPTS} attempts left
              </span>
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--lg btn--full"
              disabled={isSubmitting || rateStatus.isLocked}
            >
              {rateStatus.isLocked
                ? `Locked (${lockSeconds}s)`
                : isSubmitting
                  ? 'Verifying session…'
                  : 'Sign in'}
            </button>
          </form>
        </section>

        <aside className="demo-roster" aria-label="Demo staff accounts">
          <div className="demo-roster__header">
            <span className="eyebrow">MVP Demo Access (1–3 Staff Users)</span>
            <h2>Quick-fill staff credentials</h2>
            <p>
              Select any staff role below to auto-fill credentials, or enter a wrong password 5
              times to test rate-limiting.
            </p>
          </div>

          <div className="staff-list">
            {DEMO_STAFF_ACCOUNTS.map((user) => (
              <div key={user.id} className="staff-card">
                <div className="staff-card__identity">
                  <div className="avatar">{user.initials}</div>
                  <div>
                    <div className="staff-card__name">
                      <strong>{user.name}</strong>
                      <span className="role-tag">{user.role}</span>
                    </div>
                    <div className="staff-card__creds mono">
                      <span>{user.email}</span>
                      <span>Pass: {user.demoPasscode}</span>
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn--secondary btn--sm"
                  onClick={() => handleQuickFill(user.email, user.demoPasscode)}
                  disabled={rateStatus.isLocked}
                >
                  Use
                </button>
              </div>
            ))}
          </div>

          <div className="demo-roster__foot">
            <p>
              <strong>Security note:</strong> This frontend MVP uses browser{' '}
              <code>crypto.subtle</code> SHA-256 verification, <code>sessionStorage</code> token
              binding, and <code>localStorage</code> rate-limit counters.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
