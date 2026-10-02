import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { Input } from '../components/common/Input';
import { Button } from '../components/common/Button';
import { ThemeToggle } from '../components/common/ThemeToggle';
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

/* ---------- Mercury background blobs ---------- */
function MercuryBackground() {
  // CSS-only mercury: large soft gradient circles, no fragile SVG filter
  const blobs = [
    { cls: 'w-[700px] h-[700px] bg-gradient-to-br from-[#B91C1C]/60 to-[#5A1515]/20', pos: 'top-[-15%] left-[-15%]', blur: 'blur-[120px]', d: '20s', delay: '-5s' },
    { cls: 'w-[600px] h-[600px] bg-gradient-to-tr from-[#C9A898]/50 to-[#A87B6D]/15', pos: 'top-[25%] right-[-15%]', blur: 'blur-[100px]', d: '22s', delay: '-8s' },
    { cls: 'w-[500px] h-[500px] bg-gradient-to-b from-[#EAD8D0]/50 to-[#C8A090]/20', pos: 'bottom-[-10%] left-[5%]', blur: 'blur-[90px]', d: '18s', delay: '-2s' },
    { cls: 'w-[450px] h-[450px] bg-gradient-to-tl from-[#D4A898]/40 to-[#A87B6D]/10', pos: 'top-[55%] left-[10%]', blur: 'blur-[80px]', d: '25s', delay: '-12s' },
  ];
  return (
    <div aria-hidden='true' className='pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--bg-canvas)]' style={{ backgroundImage: 'radial-gradient(ellipse at 20% 30%, rgba(185,28,28,0.15) 0%, transparent 60%), radial-gradient(ellipse at 80% 70%, rgba(185,28,28,0.12) 0%, transparent 60%)' }}>
      {blobs.map((b, i) => (
        <div key={i} className={`absolute rounded-full opacity-80 ${b.cls} ${b.blur} ${b.pos}`} style={{ animation: `mercury-float ${b.d} infinite alternate ease-in-out`, animationDelay: b.delay, willChange: 'transform' }} />
      ))}
    </div>
  );
}

export const LoginPage = () => {
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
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
    <>
      <style>{`
        @keyframes mercury-float {
          0% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(8vw, 6vh) scale(1.15); }
          66% { transform: translate(-4vw, 3vh) scale(0.9); }
          100% { transform: translate(6vw, -4vh) scale(1.05); }
        }
        @media (prefers-reduced-motion: reduce) {
          .mercury-animated { animation: none !important; }
        }
      `}</style>

      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col relative overflow-hidden transition-colors duration-200">
        <MercuryBackground />

        {/* Header */}
        <header className="relative z-10 p-4 sm:p-6 flex items-center justify-between max-w-6xl mx-auto w-full">
          <Link to="/" className="flex items-center space-x-3 group focus:outline-none">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] p-0.5 flex items-center justify-center group-hover:scale-105 transition-transform shadow-lg shadow-[#B91C1C]/20">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-white" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" fill="currentColor" fillOpacity="0.25" />
                <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
                <path d="M12 9v6m-3-3h6" stroke="white" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            <span className="text-xl font-extrabold tracking-tight text-[var(--text-primary)]">
              Life<span className="text-[var(--color-primary)]">Link</span>
            </span>
          </Link>
          <ThemeToggle />
        </header>

        {/* Center Card */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-8">
          <div className="max-w-[420px] w-full bg-[var(--bg-surface)]/80 backdrop-blur-xl rounded-3xl border border-[var(--border-subtle)] shadow-[0_24px_60px_rgba(0,0,0,0.25)] p-8 sm:p-10 relative overflow-hidden">
            {/* Subtle top glow line */}
            <div className="absolute top-0 left-8 right-8 h-px bg-gradient-to-r from-transparent via-[var(--color-primary)]/30 to-transparent" aria-hidden="true" />

            <div className="text-center mb-10">
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.04em] text-[var(--text-primary)] leading-[1.05] mb-3" style={{ fontFamily: 'var(--font-display)' }}>
                Welcome Back
              </h1>
              <p className="text-sm text-[var(--text-muted)] font-light">Access your LifeLink emergency blood network portal</p>
            </div>

            {error && (
              <div className="px-4 py-3 rounded-xl mb-6 text-sm font-medium bg-red-500/10 text-red-500 border border-red-500/20 flex items-start gap-2.5" role="alert">
                <span aria-hidden="true">⚠</span>
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} noValidate>
              <div className="mb-6 relative">
                <label htmlFor="login-email" className="block text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--text-muted)] mb-3 leading-tight">Email Address</label>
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

              <div className="mb-7 relative">
                <label htmlFor="login-password" className="block text-[11px] font-extrabold uppercase tracking-[0.18em] text-[var(--text-muted)] mb-3 leading-tight">Password</label>
                <div className="relative">
                  <Input
                    id="login-password"
                    label=""
                    type={showPassword ? 'text' : 'password'}
                    register={register('password', { required: true })}
                    error={errors.password}
                    required
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    size="lg"
                    className="w-full bg-transparent border-0 border-b-2 border-[var(--border-medium)] rounded-none px-0 py-3.5 text-base text-[var(--text-primary)] focus:border-[var(--color-primary)] focus:ring-0 focus:outline-none transition-all duration-200 placeholder:text-[var(--text-muted)]/50 pr-12"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-0 top-1/2 -translate-y-1/2 p-2 text-[var(--text-muted)] hover:text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-md"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                    ) : (
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
                    )}
                  </button>
                </div>
                {errors.password && <span className="text-xs text-red-500 mt-1 block">{errors.password.message}</span>}
              </div>

              <Button
                type="submit"
                variant="primary"
                disabled={loading}
                className="w-full mt-7 py-3.5 text-sm font-bold shadow-lg shadow-[var(--color-primary)]/20 relative overflow-hidden group"
              >
                <span className="relative z-10">{loading ? 'Authenticating…' : 'Sign In to Account'}</span>
                <span className="absolute inset-0 bg-gradient-to-r from-[var(--color-primary)] to-[var(--color-primary-hover)] opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
              </Button>
            </form>

            <div className="mt-8 text-center pt-6 border-t border-[var(--border-subtle)] space-y-3">
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Don't have an account?{' '}
                <Link to="/register" className="text-[var(--color-primary)] font-bold hover:underline underline-offset-2">Create an account</Link>
              </p>
              <div className="flex justify-center gap-4 text-[11px] text-[var(--text-muted)]">
                <Link to="/" className="hover:text-[var(--text-primary)] transition-colors">← Back to Homepage</Link>
              </div>
            </div>
          </div>
        </main>

        <footer className="relative z-10 py-4 text-center text-xs text-[var(--text-muted)]">
          © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
        </footer>
      </div>
    </>
  );
};
