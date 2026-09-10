import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '../../lib/supabaseClient';
import { useToast } from '../../context/ToastContext';
import { Input } from '../common/Input';
import { Button } from '../common/Button';

/**
 * Pledge form schema and validation
 */
const pledgeSchema = z.object({
  fullName: z.string()
    .min(2, 'Full name must be at least 2 characters')
    .max(255, 'Full name is too long')
    .trim(),
  email: z.string()
    .email('Invalid email address')
    .max(255, 'Email is too long')
    .transform(val => val.toLowerCase().trim()),
  city: z.string()
    .min(2, 'City must be at least 2 characters')
    .max(255, 'City is too long')
    .trim(),
  ageConfirmed: z.boolean()
    .refine(val => val === true, {
      message: 'You must confirm that you are 18 years or older',
    }),
  pledgeConfirmed: z.boolean()
    .refine(val => val === true, {
      message: 'You must confirm your pledge to donate blood',
    }),
});

/**
 * PledgeForm Component
 *
 * Collects pledge information from public users without requiring authentication.
 * Submits data to server-side RPC for validation and certificate generation.
 */
export const PledgeForm = ({ onSuccess }) => {
  const [loading, setLoading] = useState(false);
  const { success, error } = useToast();

  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
    reset,
  } = useForm({
    resolver: zodResolver(pledgeSchema),
    mode: 'onBlur',
    defaultValues: {
      fullName: '',
      email: '',
      city: '',
      ageConfirmed: false,
      pledgeConfirmed: false,
    },
  });

  const onSubmit = async (data) => {
    setLoading(true);

    try {
      // Call server-side RPC to create pledge safely
      const { data: result, error: rpcError } = await supabase.rpc('create_pledge', {
        p_full_name: data.fullName,
        p_email: data.email,
        p_city: data.city,
        p_age_confirmed: data.ageConfirmed,
        p_pledge_confirmed: data.pledgeConfirmed,
      });

      if (rpcError) {
        throw new Error(rpcError.message || 'Failed to create pledge');
      }

      if (!result || !result[0]) {
        throw new Error('No response from server');
      }

      const pledgeResult = result[0];

      if (!pledgeResult.success) {
        throw new Error(pledgeResult.error || 'Failed to create pledge');
      }

      // Success - now send email via Edge Function
      try {
        const appUrl = import.meta.env.VITE_APP_URL || window.location.origin;

        const emailResponse = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-pledge-certificate`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
            },
            body: JSON.stringify({
              pledgeId: pledgeResult.id || '',
              email: data.email,
              fullName: data.fullName,
              certificateNumber: pledgeResult.certificate_number,
            }),
          }
        );

        if (!emailResponse.ok) {
          console.warn('Email sending failed, but pledge was created');
        }
      } catch (emailError) {
        console.warn('Error calling email function:', emailError);
        // Don't fail the entire pledge if email fails
      }

      success('Pledge created successfully!');

      reset();
      onSuccess({
        certificateNumber: pledgeResult.certificate_number,
        fullName: data.fullName,
        email: data.email,
        pledgedAt: pledgeResult.pledged_at,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to create pledge';
      error(errorMessage, 5000);
      console.error('Pledge creation error:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {/* Full Name */}
      <Input
        label="Full Name"
        type="text"
        placeholder="Enter your full name"
        required
        error={errors.fullName}
        register={register('fullName')}
        disabled={loading}
      />

      {/* Email */}
      <Input
        label="Email Address"
        type="email"
        placeholder="Enter your email address"
        required
        error={errors.email}
        register={register('email')}
        disabled={loading}
      />

      {/* City */}
      <Input
        label="City"
        type="text"
        placeholder="Enter your city"
        required
        error={errors.city}
        register={register('city')}
        disabled={loading}
      />

      {/* Age Confirmation Checkbox */}
      <div className="space-y-2">
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            {...register('ageConfirmed')}
            disabled={loading}
            className="w-5 h-5 rounded border-[var(--border-medium)] text-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-0 cursor-pointer mt-1"
            aria-label="Confirm age requirement"
          />
          <span className="text-sm text-[var(--text-secondary)] leading-relaxed">
            I confirm that I am <strong>18 years or older.</strong>
          </span>
        </label>
        {errors.ageConfirmed && (
          <p className="text-xs font-semibold text-[var(--color-danger)] flex items-center gap-1">
            <span aria-hidden="true">⚠</span>
            <span>{errors.ageConfirmed.message}</span>
          </p>
        )}
      </div>

      {/* Pledge Confirmation Checkbox */}
      <div className="space-y-2">
        <label className="flex items-start gap-3 cursor-pointer select-none">
          <input
            type="checkbox"
            {...register('pledgeConfirmed')}
            disabled={loading}
            className="w-5 h-5 rounded border-[var(--border-medium)] text-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)] focus:ring-offset-0 cursor-pointer mt-1"
            aria-label="Confirm pledge to donate blood"
          />
          <span className="text-sm text-[var(--text-secondary)] leading-relaxed">
            I pledge to donate blood when I am <strong>eligible and able to do so.</strong>
          </span>
        </label>
        {errors.pledgeConfirmed && (
          <p className="text-xs font-semibold text-[var(--color-danger)] flex items-center gap-1">
            <span aria-hidden="true">⚠</span>
            <span>{errors.pledgeConfirmed.message}</span>
          </p>
        )}
      </div>

      {/* Disclaimer */}
      <p className="text-xs text-[var(--text-muted)] leading-relaxed py-3 px-4 bg-[var(--bg-surface-secondary)] rounded-lg border border-[var(--border-subtle)]">
        This pledge is a voluntary commitment to donate blood. Actual donation eligibility depends on medical criteria determined at the time of donation.
      </p>

      {/* Submit Button */}
      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        loading={loading}
        disabled={!isValid || loading}
      >
        Take the Pledge
      </Button>
    </form>
  );
};
