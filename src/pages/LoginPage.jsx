import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { ThemeToggle } from '../components/common/ThemeToggle';
import { supabase } from '../lib/supabaseClient';

// Lowercase role values exactly as stored in the database
const DASHBOARD_ROUTES = {
  donor:          '/dashboard/donor',
  requester:      '/dashboard/requester',
  hospital_admin: '/dashboard/hospital-admin',
  super_admin:    '/dashboard/super-admin',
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

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setError('');

    try {
      // Step 1: authenticate
      const result = await signIn(data.email, data.password);
      if (!result.success) {
        setError(result.error);
        return;
      }

      // Step 2: fetch profile from public.users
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
        setError(
          'Your account profile was not found. Please contact the administrator or register again.'
        );
        await supabase.auth.signOut();
        return;
      }

      // Step 3: resolve dashboard route
      const route = DASHBOARD_ROUTES[userData.role];
      if (!route) {
        console.error('Unknown role value in database:', userData.role);
        setError('Your account has an invalid role. Please contact the administrator.');
        await supabase.auth.signOut();
        return;
      }

      // Step 4: navigate
      setLoading(false);
      navigate(route);
    } catch (err) {
      console.error('Unexpected login error:', err);
      setError('An unexpected error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between relative overflow-hidden transition-colors duration-200">
      
      {/* Top Bar with Logo and Theme Toggle */}
      <header className="p-4 sm:p-6 flex items-center justify-between max-w-6xl mx-auto w-full z-10">
        <Link to="/" className="flex items-center space-x-3 group focus:outline-none">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#C8102E] to-[#E21A3A] p-0.5 shadow-md shadow-[#C8102E]/25 flex items-center justify-center group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-white" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
              <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
              <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
          <span className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
            Life<span className="text-[#C8102E] dark:text-[#E21A3A]">Link</span>
          </span>
        </Link>
        <ThemeToggle />
      </header>

      {/* Center Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 relative z-10">
        {/* Subtle ambient lighting */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[450px] h-[450px] bg-[#C8102E]/10 dark:bg-[#C8102E]/15 rounded-full blur-[140px] pointer-events-none" />

        <div className="max-w-md w-full bg-[var(--bg-surface)] rounded-3xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-7 sm:p-9 relative">
          
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#C8102E]/10 text-[#C8102E] dark:text-[#E21A3A] mb-4">
              <svg viewBox="0 0 24 24" fill="none" className="w-6 h-6" stroke="currentColor" strokeWidth="2">
                <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
                <polyline points="10 17 15 12 10 7" />
                <line x1="15" y1="12" x2="3" y2="12" />
              </svg>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Welcome Back
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1.5">
              Access your LifeLink emergency blood network portal
            </p>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 px-4 py-3 rounded-xl mb-6 text-xs sm:text-sm font-medium flex items-start gap-2">
              <span className="text-base leading-none">⚠</span>
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)}>
            <Input
              label="Email Address"
              type="email"
              register={register('email')}
              error={errors.email}
              required
              placeholder="name@example.com"
            />

            <Input
              label="Password"
              type="password"
              register={register('password')}
              error={errors.password}
              required
              placeholder="Enter your password"
            />

            <Button
              type="submit"
              variant="primary"
              disabled={loading}
              className="w-full mt-4 py-3 text-sm font-bold shadow-md"
            >
              {loading ? 'Authenticating…' : 'Sign In to Account'}
            </Button>
          </form>

          <div className="mt-8 text-center pt-6 border-t border-[var(--border-subtle)] space-y-3">
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              Don't have an account?{' '}
              <Link to="/register" className="text-[#C8102E] dark:text-[#E21A3A] font-bold hover:underline">
                Create an account
              </Link>
            </p>

            <div>
              <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
                ← Back to Homepage
              </Link>
            </div>
          </div>

        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs text-[var(--text-muted)] z-10">
        © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
