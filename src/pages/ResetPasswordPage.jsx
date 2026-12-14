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
      <div className="max-w-[400px] w-full bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-8 sm:p-10">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mb-2">
            Reset password
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-normal">
            Choose a strong new password for your LifeLink account
          </p>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-lg mb-6 text-xs sm:text-sm font-medium bg-red-500/10 text-red-500 border border-red-500/20" role="alert">
            {error}
          </div>
        )}

        {done ? (
          <div className="space-y-4 text-center">
            <div className="px-4 py-3 rounded-lg text-xs sm:text-sm font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              Password updated successfully. Redirecting to sign in…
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
          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-5">
              <label htmlFor="new-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">New password</label>
              <Input
                id="new-password"
                label=""
                type="password"
                register={register('password')}
                error={errors.password}
                placeholder="At least 8 characters"
                autoComplete="new-password"
                size="lg"
                className="w-full bg-transparent border-0 border-b-2 border-[var(--border-medium)] rounded-none px-0 py-3 text-base text-[var(--text-primary)] focus:border-[var(--color-primary)] focus:ring-0 focus:outline-none"
              />
              {errors.password && <span className="text-xs text-red-500 mt-1 block">{errors.password.message}</span>}
            </div>

            <div className="mb-6">
              <label htmlFor="confirm-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Confirm password</label>
              <Input
                id="confirm-password"
                label=""
                type="password"
                register={register('confirmPassword')}
                error={errors.confirmPassword}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                size="lg"
                className="w-full bg-transparent border-0 border-b-2 border-[var(--border-medium)] rounded-none px-0 py-3 text-base text-[var(--text-primary)] focus:border-[var(--color-primary)] focus:ring-0 focus:outline-none"
              />
              {errors.confirmPassword && <span className="text-xs text-red-500 mt-1 block">{errors.confirmPassword.message}</span>}
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={loading}
              className="w-full py-3 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] cursor-pointer"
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
