import { useState, type FormEvent } from 'react';
import { Lock, AlertTriangle, ArrowLeft } from 'lucide-react';
import { loginAdmin } from '../lib/api';

interface AdminLoginPageProps {
  configured: boolean;
  onLoginSuccess: () => void;
  onNavigate: (path: string) => void;
}

export function AdminLoginPage({
  configured,
  onLoginSuccess,
  onNavigate,
}: AdminLoginPageProps) {
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);
    try {
      const ok = await loginAdmin(password);
      if (ok) {
        setPassword('');
        onLoginSuccess();
      } else {
        setLoginError('Invalid administrator password.');
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoggingIn(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 pt-14 pb-20">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 mb-6"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Storefront</span>
      </button>

      <div className="bg-white border border-zinc-200 rounded-2xl p-8 shadow-xs">
        <div className="w-10 h-10 rounded-lg bg-zinc-100 flex items-center justify-center text-zinc-900 mb-5">
          <Lock className="w-5 h-5" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-semibold text-zinc-900">Admin Sign In</h1>
        <p className="text-sm text-zinc-600 mt-1">
          Sign in with your store administrator password to access inventory, product editing, and orders.
        </p>

        {!configured && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 leading-relaxed"
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              Server authentication is not configured. Set both{' '}
              <span className="font-mono font-semibold">ADMIN_PASSWORD</span> and{' '}
              <span className="font-mono font-semibold">SESSION_SECRET</span> environment variables on the server to enable sign-in.
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {loginError && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
            >
              {loginError}
            </div>
          )}

          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-zinc-700 mb-1">
              Administrator Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={!configured || loggingIn}
              className="w-full px-3.5 py-2.5 text-sm border border-zinc-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:bg-zinc-50 disabled:text-zinc-400"
              placeholder="Enter administrator password"
            />
          </div>

          <button
            type="submit"
            disabled={!configured || loggingIn}
            className="w-full py-2.5 px-4 rounded-lg bg-zinc-900 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loggingIn ? 'Verifying...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
