import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AuthFlowShell } from '../components/auth/AuthFlowShell';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabaseClient';

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  });

export const ResetPasswordPage = () => {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const { updatePassword } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(resetSchema) });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data?.session) setReady(true);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) {
        setReady(true);
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const onSubmit = async (data) => {
    setError('');
    setLoading(true);
    try {
      const res = await updatePassword(data.password);
      if (!res.success) {
        setError(res.error || 'Could not update password. Your recovery link may have expired.');
        return;
      }
      setDone(true);
      await supabase.auth.signOut();
      setTimeout(() => navigate('/login'), 2500);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthFlowShell>
      <div className="max-w-[400px] w-full bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-6 sm:p-8">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] mb-1.5">
            Reset password
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-normal">
            Choose a strong password for your LifeLink account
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

        {done ? (
          <div className="space-y-4 text-center">
            <div className="px-3.5 py-2.5 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25">
              Password updated. Redirecting to sign in…
            </div>
            <Link to="/login" className="inline-block text-xs font-semibold text-[var(--color-primary)] hover:underline">
              Continue to sign in
            </Link>
          </div>
        ) : !ready ? (
          <div className="space-y-4 text-center text-xs sm:text-sm text-[var(--text-secondary)]">
            <p>
              Open the password reset link sent to your email address to set a new password.
            </p>
            <Link to="/login" className="inline-block text-xs font-semibold text-[var(--color-primary)] hover:underline">
              Back to sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
            <div>
              <label htmlFor="new-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                New password
              </label>
              <Input
                id="new-password"
                label=""
                type="password"
                register={register('password')}
                error={errors.password}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                containerClassName="mb-0"
              />
            </div>

            <div>
              <label htmlFor="confirm-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Confirm password
              </label>
              <Input
                id="confirm-password"
                label=""
                type="password"
                register={register('confirmPassword')}
                error={errors.confirmPassword}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                containerClassName="mb-0"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={loading}
              className="w-full py-2.5 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] cursor-pointer"
            >
              <span>{loading ? 'Updating…' : 'Update password'}</span>
            </Button>
          </form>
        )}
      </div>
    </AuthFlowShell>
  );
};

export default ResetPasswordPage;
