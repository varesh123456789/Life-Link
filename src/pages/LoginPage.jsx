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
  super_admin: '/dashboard/super-admin',
};

const loginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const LoginPage = () => {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signIn } = useAuth();
  const navigate = useNavigate();

  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(loginSchema),
  });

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
        .from('users').select('role').eq('id', result.user.id).single();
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
      <div className="max-w-[400px] w-full bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-8 sm:p-10 relative">
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)] mb-2">
            Sign in
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-normal">
            Access your LifeLink emergency blood network portal
          </p>
        </div>

        {error && (
          <div className="px-4 py-3 rounded-lg mb-6 text-xs sm:text-sm font-medium bg-red-500/10 text-red-500 border border-red-500/20 flex items-start gap-2.5" role="alert">
            <svg className="w-4 h-4 text-red-500 shrink-0 mt-0.5" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" /></svg>
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="mb-6 relative">
            <label htmlFor="login-email" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Email address</label>
            <div className="relative">
              <Input
                id="login-email"
                label=""
                type="email"
                register={register('email', { required: true })}
                error={errors.email}
                required
                placeholder="name@example.com"
                autoComplete="email"
                size="lg"
                className="w-full bg-transparent border-0 border-b-2 border-[var(--border-medium)] rounded-none px-0 py-3.5 text-base text-[var(--text-primary)] focus:border-[var(--color-primary)] focus:ring-0 focus:outline-none transition-all duration-200 placeholder:text-[var(--text-muted)]/50"
              />
            </div>
            {errors.email && <span className="text-xs text-red-500 mt-1 block">{errors.email.message}</span>}
          </div>

          <div className="mb-6 relative">
            <label htmlFor="login-password" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">Password</label>
            <div className="relative">
              <Input
                id="login-password"
                label=""
                type="password"
                register={register('password', { required: true })}
                error={errors.password}
                required
                placeholder="Enter your password"
                autoComplete="current-password"
                size="lg"
                className="w-full bg-transparent border-0 border-b-2 border-[var(--border-medium)] rounded-none px-0 py-3 text-base text-[var(--text-primary)] focus:border-[var(--color-primary)] focus:ring-0 focus:outline-none transition-colors placeholder:text-[var(--text-muted)]/50 pr-12"
              />
            </div>
            {errors.password && <span className="text-xs text-red-500 mt-1 block">{errors.password.message}</span>}
          </div>

          <Button
            type="submit"
            variant="primary"
            disabled={loading}
            className="w-full mt-6 py-3 text-sm font-semibold rounded-lg bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
          >
            <span>{loading ? 'Authenticating…' : 'Sign in'}</span>
          </Button>
        </form>

        <div className="mt-8 text-center pt-6 border-t border-[var(--border-subtle)]">
          <p className="text-xs sm:text-sm text-[var(--text-muted)]">
            Don't have an account?{' '}
            <Link to="/register" className="text-[var(--color-primary)] font-semibold hover:underline underline-offset-2">Create an account</Link>
          </p>
        </div>
      </div>
    </AuthFlowShell>
  );
};
