import React, { useState } from 'react';
import { getRoleDefaultLabel, useRituals } from '../store/ritualsStore';

export const AuthGate: React.FC = () => {
  const { users, tenants, loginDemoUser, registerWithEmail, requestLoginOtp, verifyEmailOtp } =
    useRituals();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'credentials' | 'otp'>('credentials');
  const [name, setName] = useState('');
  const [publicId, setPublicId] = useState('');
  const [email, setEmail] = useState('aarav.24@campus.edu');
  const [password, setPassword] = useState('campus2026');
  const [tenantId, setTenantId] = useState(tenants[0].id);
  const [pendingUserId, setPendingUserId] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [issuedDemoOtp, setIssuedDemoOtp] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (mode === 'register') {
      const res = registerWithEmail(name, email, publicId, tenantId);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Registration failed.');
        return;
      }
      setPendingUserId(res.data.pendingUserId);
      setIssuedDemoOtp(res.data.demoOtp);
      setInfo('Account created as pending. Verify the 6-digit Email OTP below.');
      setStep('otp');
    } else {
      if (!password.trim()) {
        setError('Password is required.');
        return;
      }
      const res = requestLoginOtp(email);
      if (!res.ok || !res.data) {
        setError(res.error ?? 'Could not send login OTP.');
        return;
      }
      setPendingUserId(res.data.userId);
      setIssuedDemoOtp(res.data.demoOtp);
      setInfo('6-digit Email OTP dispatched via SMTP outbox.');
      setStep('otp');
    }
  };

  const handleVerifyOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = verifyEmailOtp(pendingUserId, otpInput);
    if (!res.ok) {
      setError(res.error ?? 'OTP verification failed.');
    }
  };

  const handleResendOtp = () => {
    setError('');
    const res = requestLoginOtp(email);
    if (res.ok && res.data) {
      setIssuedDemoOtp(res.data.demoOtp);
      setInfo('New 6-digit OTP sent. Previous code invalidated.');
    } else {
      setError(res.error ?? 'Failed to resend OTP.');
    }
  };

  const quickUsers = users.filter((u) =>
    ['u-aarav', 'u-ananya', 'u-manager-chai', 'u-worker-dev', 'u-admin'].includes(u.id)
  );

  return (
    <div className="min-h-screen bg-light-surface flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Email OTP Auth Form */}
        <section className="lg:col-span-7 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded bg-light-primary text-light-on-primary font-display text-lg">
              R
            </span>
            <div>
              <h1 className="font-headline text-2xl font-bold text-light-on-surface">
                Rituals Campus Access
              </h1>
              <p className="text-sm text-light-on-surface-variant">
                Email OTP verification &amp; tenant-scoped JWT session
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded bg-light-surface-container-low border border-light-outline-variant">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setStep('credentials');
                setError('');
              }}
              className={`py-2 px-3 rounded text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Sign in with OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setStep('credentials');
                setError('');
              }}
              className={`py-2 px-3 rounded text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-light-primary text-light-on-primary'
                  : 'text-light-on-surface-variant hover:text-light-on-surface'
              }`}
            >
              Register student
            </button>
          </div>

          {step === 'credentials' ? (
            <form onSubmit={handleRequestOtp} className="flex flex-col gap-4">
              {mode === 'register' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="flex flex-col gap-1">
                      <label htmlFor="auth-name" className="text-xs font-semibold text-light-on-surface">
                        Full name
                      </label>
                      <input
                        id="auth-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g., Kabir Verma"
                        className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-col gap-1">
                      <label htmlFor="auth-pubid" className="text-xs font-semibold text-light-on-surface">
                        Unique public ID
                      </label>
                      <input
                        id="auth-pubid"
                        type="text"
                        required
                        value={publicId}
                        onChange={(e) => setPublicId(e.target.value)}
                        placeholder="@kabir_25"
                        className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm font-mono text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="auth-tenant" className="text-xs font-semibold text-light-on-surface">
                      College campus
                    </label>
                    <select
                      id="auth-tenant"
                      value={tenantId}
                      onChange={(e) => setTenantId(e.target.value)}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                    >
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div className="flex flex-col gap-1">
                <label htmlFor="auth-email" className="text-xs font-semibold text-light-on-surface">
                  Campus email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="auth-pass" className="text-xs font-semibold text-light-on-surface">
                  Password
                </label>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                />
              </div>

              {error && (
                <p className="text-xs font-semibold text-light-error bg-light-error-container px-3 py-2 rounded">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors"
              >
                {mode === 'register' ? 'Create pending account & send OTP' : 'Request Email OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4">
              {info && (
                <p className="text-xs font-semibold text-light-secondary bg-light-secondary-container/40 px-3 py-2 rounded">
                  {info}
                </p>
              )}
              <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3 flex items-center justify-between">
                <span className="text-xs text-light-on-surface-variant">
                  SMTP preview code (for testing):
                </span>
                <span className="font-mono text-sm font-semibold text-light-primary tabular-nums">
                  {issuedDemoOtp}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="otp-code" className="text-xs font-semibold text-light-on-surface">
                  Enter 6-digit Email OTP
                </label>
                <input
                  id="otp-code"
                  type="text"
                  maxLength={6}
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="6-digit code"
                  className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2.5 text-lg font-mono tracking-widest text-light-on-surface focus:border-light-primary focus:outline-none tabular-nums"
                />
              </div>

              {error && (
                <p className="text-xs font-semibold text-light-error bg-light-error-container px-3 py-2 rounded">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="flex-1 py-2.5 px-4 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors"
                >
                  Verify OTP &amp; sign in
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  className="py-2.5 px-4 rounded border border-light-outline-variant text-sm font-semibold text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap"
                >
                  Resend
                </button>
              </div>
              <button
                type="button"
                onClick={() => setStep('credentials')}
                className="text-xs text-light-on-surface-variant hover:text-light-on-surface underline self-start"
              >
                Use a different email
              </button>
            </form>
          )}
        </section>

        {/* Right: Role Directory Quick Entry */}
        <aside className="lg:col-span-5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-3">
          <h2 className="font-headline text-lg font-bold text-light-on-surface">
            Role workspaces
          </h2>
          <p className="text-xs text-light-on-surface-variant">
            Select a verified campus account to inspect role-specific screens and server-enforced permissions.
          </p>

          <div className="flex flex-col gap-2 mt-1">
            {quickUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => {
                  const res = loginDemoUser(u.id);
                  if (!res.ok) setError(res.error ?? 'Blocked');
                }}
                className="w-full text-left p-3 rounded border border-light-outline-variant bg-light-surface-container-low hover:border-light-primary transition-colors flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-light-on-surface truncate">{u.name}</p>
                  <p className="font-mono text-xs text-light-on-surface-variant truncate">
                    {u.publicId} · {getRoleDefaultLabel(u.role)}
                  </p>
                </div>
                <span className="text-xs font-semibold text-light-primary whitespace-nowrap shrink-0">
                  Sign in →
                </span>
              </button>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
};
