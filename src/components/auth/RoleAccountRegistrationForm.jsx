import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { Input } from '../common/Input';
import { Select } from '../common/Select';
import { Button } from '../common/Button';
import { INDIAN_CITIES } from '../../utils/cities';

const accountSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Must contain at least one number'),
  confirmPassword: z.string(),
  phone: z.string().regex(/^[0-9]{10}$/, 'Phone must be 10 digits'),
  city: z.string().min(1, 'City is required'),
}).refine((data) => data.password === data.confirmPassword, {
  message: "Passwords don't match",
  path: ['confirmPassword'],
});

/**
 * Shared registration form for non-donor account roles ('requester', 'organizer').
 */
export const RoleAccountRegistrationForm = ({
  role,
  title,
  subtitle,
  submitLabel,
  namePlaceholder = 'e.g. Priya Patel',
  emailPlaceholder = 'priya@example.com',
  infoNote = null,
  onBack,
}) => {
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(accountSchema),
  });

  const onSubmit = async (data) => {
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      const result = await signUp({
        email: data.email,
        password: data.password,
        userData: {
          name: data.name,
          phone: data.phone,
          city: data.city,
        },
        role,
      });

      if (!result.success) {
        throw new Error(result.error);
      }

      setSuccess('Registration successful! Please check your email to verify your account.');
      setTimeout(() => {
        navigate('/login');
      }, 3000);
    } catch (err) {
      console.error('Registration error:', err);
      setError(err.message || 'Registration failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-7 sm:p-9 max-w-2xl mx-auto text-[var(--text-primary)]">
      <div className="flex items-center justify-between pb-6 border-b border-[var(--border-subtle)] mb-8">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {title}
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onBack}
          className="text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors py-1.5 px-3 rounded-lg hover:bg-[var(--bg-surface-secondary)] cursor-pointer"
        >
          ← Change Role
        </button>
      </div>

      {infoNote && (
        <div className="px-4 py-3 rounded-md mb-6 text-xs sm:text-sm bg-[var(--bg-surface-secondary)] text-[var(--text-secondary)] border border-[var(--border-subtle)]">
          {infoNote}
        </div>
      )}

      {error && (
        <div className="app-status-danger px-4 py-3 rounded-md mb-6 text-xs sm:text-sm font-medium flex items-start gap-2 border">
          <span className="text-base leading-none">⚠</span>
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="app-status-success px-4 py-3 rounded-md mb-6 text-xs sm:text-sm font-medium flex items-start gap-2 border">
          <span className="text-base leading-none">✓</span>
          <span>{success}</span>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)}>
        <div className="grid md:grid-cols-2 gap-4">
          <Input
            label="Full Name"
            register={register('name')}
            error={errors.name}
            required
            placeholder={namePlaceholder}
          />

          <Input
            label="Email Address"
            type="email"
            register={register('email')}
            error={errors.email}
            required
            placeholder={emailPlaceholder}
          />

          <Input
            label="Password"
            type="password"
            register={register('password')}
            error={errors.password}
            required
            placeholder="Min 8 chars, uppercase, digit"
          />

          <Input
            label="Confirm Password"
            type="password"
            register={register('confirmPassword')}
            error={errors.confirmPassword}
            required
            placeholder="Re-enter your password"
          />

          <Input
            label="Phone Number"
            type="tel"
            register={register('phone')}
            error={errors.phone}
            required
            placeholder="10-digit mobile number"
          />

          <Select
            label="City"
            options={INDIAN_CITIES}
            register={register('city')}
            error={errors.city}
            required
            placeholder="Select your city"
          />
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--border-subtle)] flex flex-wrap gap-4">
          <Button
            type="button"
            variant="secondary"
            onClick={onBack}
            className="flex-1 text-sm py-2.5"
          >
            ← Back
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={loading}
            className="flex-2 text-sm py-2.5 shadow-md font-bold"
          >
            {loading ? 'Creating Account…' : submitLabel}
          </Button>
        </div>
      </form>
    </div>
  );
};
