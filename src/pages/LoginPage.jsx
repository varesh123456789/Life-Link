import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { AuthFlowShell } from '../components/auth/AuthFlowShell';
import { supabase } from '../lib/supabaseClient';

const DASHBOARD_ROUTES = {
  donor: '/dashboard/donor',
  requester: '/dashboard/requester',
  organizer: '/dashboard/organizer',
  admin: '/dashboard/admin',
};

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const LoginPage = () => {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resetMode, setResetMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [resetLoading, setResetLoading] = useState(false);
  const { signIn, requestPasswordReset } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    const targetEmail = (resetEmail || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    setResetLoading(true);
    try {
      const res = await requestPasswordReset(targetEmail);
      if (!res.success) {
        setError(res.error || 'Could not send reset email. Please try again.');
        return;
      }
      setResetMessage('If an account exists for that email, a password reset link has been sent.');
    } finally {
      setResetLoading(false);
    }
  };

  const onSubmit = async (data) => {
    setLoading(true);
    setError('');
    try {
      const result = await signIn(data.email, data.password);
      if (!result.success) {
        setError(result.error);
        return;
      }
      const { data: userData, error: profileError } = await supabase
        .from('users')
        .select('role')
        .eq('id', result.user.id)
        .single();
      if (profileError) {
        console.error('Profile query error:', profileError);
        setError('Could not load your account profile. Please try again.');
        await supabase.auth.signOut();
        return;
      }
      if (!userData) {
        setError('Your account profile was not found. Please contact the administrator or register again.');
        await supabase.auth.signOut();
        return;
      }
      const route = DASHBOARD_ROUTES[userData.role];
      if (!route) {
        console.error('Unknown role:', userData.role);
        setError('Your account has an invalid role. Please contact the administrator.');
        await supabase.auth.signOut();
        return;
      }
      navigate(route);
    } catch (err) {
      console.error('Unexpected login error:', err);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFlowShell>
      <div className="max-w-[400px] w-full bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-6 sm:p-8 relative">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] mb-1.5">
            {resetMode ? 'Reset password' : 'Sign in'}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-normal">
            {resetMode
              ? 'Enter your email address to get a reset link'
              : 'Sign in to your LifeLink portal'}
          </p>
        </div>

        {error && (
          <div
            className="px-3.5 py-2.5 rounded-lg mb-5 text-xs font-medium bg-red-500/10 text-red-500 border border-red-500/20 flex items-start gap-2.5"
            role="alert"
          >
            <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="12" />
              <line x1="12" y1="16" x2="12.01" y2="16" />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {resetMessage && (
          <div
            className="px-3.5 py-2.5 rounded-lg mb-5 text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 flex items-start gap-2.5"
            role="status"
          >
            <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <span>{resetMessage}</span>
          </div>
        )}

        {resetMode ? (
          <form onSubmit={handleResetSubmit} noValidate className="space-y-4">
            <div>
              <label htmlFor="reset-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Account email address
              </label>
              <input
                id="reset-email"
                type="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                required
                placeholder="name@example.com"
                autoComplete="email"
                className="app-input"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={resetLoading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
            >
              <span>{resetLoading ? 'Sending link…' : 'Send password reset link'}</span>
            </Button>

            <button
              type="button"
              onClick={() => {
                setResetMode(false);
                setError('');
                setResetMessage('');
              }}
              className="w-full min-h-[36px] py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] rounded-lg transition-colors cursor-pointer"
            >
              Back to sign in
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Email address
              </label>
              <Input
                id="login-email"
                label=""
                type="email"
                register={register('email', { required: true })}
                error={errors.email}
                required
                placeholder="name@example.com"
                autoComplete="email"
                containerClassName="mb-0"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="login-password" className="block text-xs font-medium text-[var(--text-secondary)]">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setResetEmail(getValues('email') || '');
                    setResetMode(true);
                    setError('');
                    setResetMessage('');
                  }}
                  className="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline-offset-4 hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
              <Input
                id="login-password"
                label=""
                type="password"
                register={register('password', { required: true })}
                error={errors.password}
                required
                placeholder="Enter your password"
                autoComplete="current-password"
                containerClassName="mb-0"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={loading}
              className="w-full mt-2 py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
            >
              <span>{loading ? 'Authenticating…' : 'Sign in'}</span>
            </Button>
          </form>
        )}

        <div className="mt-6 text-center pt-5 border-t border-[var(--border-subtle)]">
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Don&apos;t have an account?{' '}
            <Link to="/register" className="text-[var(--color-primary)] font-semibold hover:underline underline-offset-2">
              Create an account
            </Link>
          </p>
        </div>
      </div>
    </AuthFlowShell>
  );
};
