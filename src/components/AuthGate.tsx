import React, { useEffect, useState } from 'react';
import { useRituals } from '../store/ritualsStore';
import type { UserRole } from '../types/rituals';
import { apiRequest } from '../utils/api';

interface AuthGateProps {
  requiredRole?: Extract<UserRole, 'admin' | 'manager' | 'worker'>;
}

export const AuthGate: React.FC<AuthGateProps> = ({ requiredRole }) => {
  const {
    tenants,
    tenantsLoading,
    tenantLoadError,
    retryLoadTenants,
    registerWithEmail,
    registerWorkerWithEmail,
    bootstrapAdmin,
    requestLoginOtp,
    resendEmailOtp,
    verifyEmailOtp,
  } = useRituals();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [step, setStep] = useState<'credentials' | 'otp' | 'approval'>('credentials');
  const [name, setName] = useState('');
  const [publicId, setPublicId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tenantId, setTenantId] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [bootstrapAvailable, setBootstrapAvailable] = useState(false);
  const [bootstrapStatusLoading, setBootstrapStatusLoading] = useState(requiredRole === 'admin');
  const [bootstrapStatusError, setBootstrapStatusError] = useState('');
  const [pendingUserId, setPendingUserId] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [issuedDemoOtp, setIssuedDemoOtp] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!tenantId && tenants[0]) setTenantId(tenants[0].id);
  }, [tenantId, tenants]);

  useEffect(() => {
    if (requiredRole !== 'admin') return;
    let active = true;
    setBootstrapStatusLoading(true);
    setBootstrapStatusError('');
    void apiRequest<{ available: boolean }>('/auth/admin-bootstrap-status')
      .then(({ available }) => {
        if (active) setBootstrapAvailable(available);
      })
      .catch((statusError: unknown) => {
        if (active) {
          setBootstrapStatusError(
            statusError instanceof Error ? statusError.message : 'Could not check first-admin setup.'
          );
        }
      })
      .finally(() => {
        if (active) setBootstrapStatusLoading(false);
      });
    return () => {
      active = false;
    };
  }, [requiredRole]);

  const canBootstrap = requiredRole === 'admin' && bootstrapAvailable;
  const canRegisterWorker = requiredRole === 'worker';

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setBusy(true);
    try {
      if (mode === 'register') {
        const res = requiredRole === 'admin'
          ? await bootstrapAdmin(name, email, publicId, tenantId, password, setupToken)
          : requiredRole === 'worker'
            ? await registerWorkerWithEmail(name, email, publicId, tenantId, password)
            : await registerWithEmail(name, email, publicId, tenantId, password);
        if (!res.ok || !res.data) {
          setError(res.error ?? 'Registration failed.');
          return;
        }
        setPendingUserId(res.data.pendingUserId);
        setIssuedDemoOtp(res.data.demoOtp ?? '');
        if (requiredRole === 'admin') setBootstrapAvailable(false);
        setInfo(requiredRole === 'worker'
          ? res.data.demoOtp
            ? 'Worker application created. Enter the test OTP; an administrator must approve your account after email verification.'
            : 'Worker application created. Check your email for the verification code, then wait for administrator approval.'
          : res.data.demoOtp
            ? 'Account created. Enter the test OTP below to verify your email.'
            : 'Account created. Check your email for the 6-digit verification code.');
      } else {
        const res = await requestLoginOtp(email, password);
        if (!res.ok || !res.data) {
          setError(res.error ?? 'Could not send login OTP.');
          return;
        }
        setPendingUserId(res.data.userId);
        setIssuedDemoOtp(res.data.demoOtp ?? '');
        setInfo(
          res.data.demoOtp
            ? 'Use the test OTP shown below.'
            : 'A 6-digit verification code was sent to your email.'
        );
      }
      setStep('otp');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await verifyEmailOtp(pendingUserId, otpInput);
      if (!res.ok) {
        setError(res.error ?? 'OTP verification failed.');
      } else if (res.data?.pendingApproval) {
        setInfo('Your email is verified. A campus administrator must approve your delivery worker account before you can sign in.');
        setStep('approval');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendOtp = async () => {
    setError('');
    setBusy(true);
    try {
      const res = await resendEmailOtp(email);
      if (res.ok && res.data) {
        setPendingUserId(res.data.userId);
        setIssuedDemoOtp(res.data.demoOtp ?? '');
        setInfo(
          res.data.demoOtp
            ? 'A new test OTP was generated. The previous code is no longer valid.'
            : 'A new verification code was sent. The previous code is no longer valid.'
        );
      } else {
        setError(res.error ?? 'Failed to resend OTP.');
      }
    } finally {
      setBusy(false);
    }
  };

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
                {requiredRole === 'admin'
                  ? mode === 'register'
                    ? 'Set up first administrator'
                    : 'Administrator sign in'
                  : requiredRole === 'manager'
                    ? 'Restaurant manager sign in'
                    : requiredRole === 'worker'
                      ? mode === 'register'
                        ? 'Delivery worker registration'
                        : 'Delivery worker sign in'
                    : 'Rituals Campus Access'}
              </h1>
              <p className="text-sm text-light-on-surface-variant">
                {requiredRole === 'admin' && mode === 'register'
                  ? 'Create the first administrator account and verify its email OTP.'
                  : requiredRole === 'worker' && mode === 'register'
                    ? 'Verify your email first; delivery access starts only after administrator approval.'
                  : requiredRole
                    ? 'Sign in with your provisioned account and verify the email OTP.'
                    : 'Email OTP verification &amp; tenant-scoped JWT session'}
              </p>
            </div>
          </div>

          {(!requiredRole ||
            (requiredRole === 'admin' && mode === 'register') ||
            (requiredRole === 'worker' && mode === 'register')) && tenantLoadError && (
            <p className="text-xs font-semibold text-light-error bg-light-error-container px-3 py-2 rounded">
              Could not load campus accounts: {tenantLoadError}
            </p>
          )}

          {requiredRole === 'admin' && bootstrapStatusError && (
            <p className="text-xs font-semibold text-light-error bg-light-error-container px-3 py-2 rounded">
              Could not check first-admin setup: {bootstrapStatusError}
            </p>
          )}

          {(!requiredRole || canBootstrap || canRegisterWorker) && (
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
                {requiredRole === 'admin' ? 'Admin sign in' : 'Sign in with OTP'}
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
                {requiredRole === 'admin'
                  ? 'First admin setup'
                  : requiredRole === 'worker'
                    ? 'Register delivery worker'
                    : 'Register student'}
              </button>
            </div>
          )}

          {step === 'credentials' ? (
            <form onSubmit={handleRequestOtp} className="flex flex-col gap-4">
              {requiredRole === 'admin' && mode === 'register' && (
                <p className="text-xs text-light-on-surface-variant">
                  This one-time setup closes as soon as the first administrator account is created.
                </p>
              )}
              {requiredRole === 'worker' && mode === 'register' && (
                <p className="text-xs text-light-on-surface-variant">
                  Verify your email first. A campus administrator must approve your account before delivery access is enabled.
                </p>
              )}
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
                      required
                      disabled={tenantsLoading || tenants.length === 0}
                      className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                    >
                      <option value="" disabled>
                        {tenantsLoading ? 'Loading campuses…' : 'Select your campus'}
                      </option>
                      {tenants.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                    {!tenantsLoading && tenants.length === 0 && (
                      <p className="text-xs text-light-on-surface-variant">
                        No active campus is configured in the backend yet.
                        <button
                          type="button"
                          onClick={retryLoadTenants}
                          className="ml-1 font-semibold text-light-primary underline"
                        >
                          Retry
                        </button>
                      </p>
                    )}
                  </div>
                  {requiredRole === 'admin' && (
                    <div className="flex flex-col gap-1">
                      <label htmlFor="auth-setup-token" className="text-xs font-semibold text-light-on-surface">
                        One-time setup token
                      </label>
                      <input
                        id="auth-setup-token"
                        type="password"
                        required
                        minLength={32}
                        autoComplete="off"
                        value={setupToken}
                        onChange={(e) => setSetupToken(e.target.value)}
                        className="rounded border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-sm text-light-on-surface focus:border-light-primary focus:outline-none"
                      />
                    </div>
                  )}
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
                  minLength={mode === 'register' ? 6 : undefined}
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
                disabled={busy || (mode === 'register' && (!tenantId || tenants.length === 0))}
                className="w-full py-2.5 px-4 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy
                  ? 'Please wait…'
                  : mode === 'register'
                    ? requiredRole === 'admin'
                      ? 'Create first admin & send OTP'
                      : requiredRole === 'worker'
                        ? 'Apply as delivery worker'
                        : 'Create account & send OTP'
                    : 'Request Email OTP'}
              </button>
            </form>
          ) : step === 'otp' ? (
            <form onSubmit={handleVerifyOtp} className="flex flex-col gap-4">
              {info && (
                <p className="text-xs font-semibold text-light-secondary bg-light-secondary-container/40 px-3 py-2 rounded">
                  {info}
                </p>
              )}
              {issuedDemoOtp && (
                <div className="rounded bg-light-surface-container-low border border-light-outline-variant p-3 flex items-center justify-between">
                  <span className="text-xs text-light-on-surface-variant">
                    Test OTP (development only):
                  </span>
                  <span className="font-mono text-sm font-semibold text-light-primary tabular-nums">
                    {issuedDemoOtp}
                  </span>
                </div>
              )}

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
                  disabled={busy}
                  className="flex-1 py-2.5 px-4 rounded bg-light-primary text-light-on-primary text-sm font-semibold hover:bg-light-primary-container transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {busy ? 'Verifying…' : 'Verify OTP & sign in'}
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={busy}
                  className="py-2.5 px-4 rounded border border-light-outline-variant text-sm font-semibold text-light-on-surface hover:bg-light-surface-container-low whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60"
                >
                  Resend
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('credentials');
                  if (requiredRole === 'admin') setMode('login');
                }}
                className="text-xs text-light-on-surface-variant hover:text-light-on-surface underline self-start"
              >
                Use a different email
              </button>
            </form>
          ) : (
            <div className="flex flex-col gap-4" role="status">
              <p className="rounded bg-light-secondary-container/40 px-3 py-3 text-sm text-light-on-surface">
                {info}
              </p>
              <p className="text-sm text-light-on-surface-variant">
                You can sign in as a delivery worker after an administrator approves your application.
              </p>
              <a
                href="/"
                className="self-start text-sm font-semibold text-light-primary underline"
              >
                Back to public menu
              </a>
            </div>
          )}
        </section>

        {/* Account information */}
        <aside className="lg:col-span-5 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-3">
          <h2 className="font-headline text-lg font-bold text-light-on-surface">
            {requiredRole
              ? requiredRole === 'admin'
                ? 'Administrator access'
                : requiredRole === 'manager'
                  ? 'Restaurant manager access'
                  : 'Delivery worker access'
              : 'Your campus account'}
          </h2>
          <p className="text-xs text-light-on-surface-variant">
            {requiredRole
              ? requiredRole === 'admin' && bootstrapAvailable
                ? 'No administrator account exists yet. First-admin setup requires the one-time token configured on the backend; never put that token in Vite environment variables.'
                : requiredRole === 'worker' && mode === 'register'
                  ? 'New delivery worker accounts must verify their email and then be approved by a campus administrator.'
                : 'This workspace requires an account provisioned with the matching role. Student registration is not available on this page.'
              : 'Sign in or register with your campus details. New registrations are saved in the connected database and activated after email OTP verification.'}
          </p>
          {requiredRole === 'admin' && bootstrapStatusLoading && (
            <p className="text-xs text-light-on-surface-variant">Checking first-admin setup availability…</p>
          )}
          {requiredRole === 'admin' && !bootstrapStatusLoading && !bootstrapAvailable && (
            <p className="text-xs text-light-on-surface-variant">
              First-admin setup is unavailable or has already been completed.
            </p>
          )}
          {!requiredRole && (
            <div className="mt-2 rounded bg-light-surface-container-low p-3 text-xs text-light-on-surface-variant">
              <p className="font-semibold text-light-on-surface">Need a campus listed?</p>
              <p className="mt-1">
                An active campus tenant must be configured in MongoDB before student registration can begin.
              </p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
