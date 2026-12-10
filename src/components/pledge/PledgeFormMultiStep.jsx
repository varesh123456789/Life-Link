import { useState, useMemo } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { supabase } from '../../lib/supabaseClient';
import { useToast } from '../../context/ToastContext';
import { Button } from '../common/Button';
import { Input } from '../common/Input';
import {
  getIndianStates,
  getDistrictsForState,
  getCitiesForDistrict,
  isValidDistrictForState,
  isValidCityForDistrict,
} from '../../utils/indianStatesDistricts';
import { validateDateOfBirth, getDobInputBounds } from '../../utils/ageCalculator';

/**
 * Enhanced pledge form schema with all new fields
 */
const pledgeSchema = z.object({
  // Step 1: Personal Information
  fullName: z.string()
    .min(2, 'Full name must be at least 2 characters')
    .max(255, 'Full name is too long')
    .trim(),
  gender: z.enum(['male', 'female', 'other'], {
    errorMap: () => ({ message: 'Please select your gender' })
  }),
  dateOfBirth: z.string().superRefine((val, ctx) => {
    const check = validateDateOfBirth(val);
    if (!check.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.error,
      });
    }
  }),
  email: z.string()
    .email('Invalid email address')
    .max(255, 'Email is too long')
    .transform(val => val.toLowerCase().trim()),
  mobileNumber: z.string()
    .regex(/^[0-9]{10}$/, 'Mobile number must be 10 digits')
    .max(20, 'Mobile number is too long'),

  // Step 1: Location
  state: z.string()
    .min(1, 'Please select your state')
    .max(100, 'State name is too long'),
  district: z.string()
    .min(1, 'Please select your district')
    .max(100, 'District name is too long'),
  city: z.string()
    .min(1, 'Please select your city')
    .max(255, 'City is too long')
    .trim(),
  pincode: z.string()
    .regex(/^[0-9]{6}$/, 'Pin code must be 6 digits')
    .max(20, 'Pin code is too long'),

  // Step 2: Confirmations
  ageConfirmed: z.boolean()
    .refine(val => val === true, {
      message: 'You must confirm that you are 18 years or older',
    }),
  pledgeConfirmed: z.boolean()
    .refine(val => val === true, {
      message: 'You must confirm your pledge to donate blood',
    }),
}).superRefine((data, ctx) => {
  if (data.state && data.district && !isValidDistrictForState(data.state, data.district)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['district'],
      message: 'Please select a valid district for the chosen state',
    });
  }
  if (data.state && data.district && data.city && !isValidCityForDistrict(data.state, data.district, data.city)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['city'],
      message: 'Please select a city belonging to the chosen district',
    });
  }
});

/**
 * PledgeFormMultiStep Component
 *
 * Beautiful multi-step pledge form with:
 * - Step 1: Your Details (Personal Info & Location)
 * - Step 2: Eligibility & Commitment (Confirmations)
 * - Step 3: Review Your Pledge
 * - Step 4: Submit & Success
 */
export const PledgeFormMultiStep = ({ onSuccess }) => {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const { success, error } = useToast();

  const {
    register,
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isValid, isDirty },
    reset,
    trigger,
  } = useForm({
    resolver: zodResolver(pledgeSchema),
    mode: 'onBlur',
    defaultValues: {
      fullName: '',
      gender: '',
      dateOfBirth: '',
      email: '',
      mobileNumber: '',
      state: '',
      district: '',
      city: '',
      pincode: '',
      ageConfirmed: false,
      pledgeConfirmed: false,
    },
  });

  // Watch form values for display and conditional rendering
  const formData = watch();
  const selectedState = watch('state');
  const selectedDistrict = watch('district');
  const dobBounds = useMemo(() => getDobInputBounds(), []);
  const availableDistricts = useMemo(
    () => selectedState ? getDistrictsForState(selectedState) : [],
    [selectedState]
  );
  const availableCities = useMemo(
    () => (selectedState && selectedDistrict ? getCitiesForDistrict(selectedState, selectedDistrict) : []),
    [selectedState, selectedDistrict]
  );

  // Determine which fields need validation for current step
  const validateStep = async (stepNumber) => {
    const fieldsToValidate = {
      1: ['fullName', 'gender', 'dateOfBirth', 'email', 'mobileNumber', 'state', 'district', 'city', 'pincode'],
      2: ['ageConfirmed', 'pledgeConfirmed'],
    };

    const fieldsToCheck = fieldsToValidate[stepNumber] || [];
    const isStepValid = await trigger(fieldsToCheck);
    return isStepValid;
  };

  const handleNextStep = async () => {
    const isStepValid = await validateStep(currentStep);
    if (isStepValid) {
      setCurrentStep(currentStep + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePreviousStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const onSubmit = async (data) => {
    setSubmitLoading(true);

    try {
      // Call server-side RPC to create pledge safely
      const { data: result, error: rpcError } = await supabase.rpc('create_pledge', {
        p_full_name: data.fullName,
        p_email: data.email,
        p_city: data.city,
        p_age_confirmed: data.ageConfirmed,
        p_pledge_confirmed: data.pledgeConfirmed,
        p_gender: data.gender,
        p_date_of_birth: data.dateOfBirth,
        p_mobile_number: data.mobileNumber,
        p_state: data.state,
        p_district: data.district,
        p_pincode: data.pincode,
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

      console.log('[PLEDGE] Pledge created successfully');
      console.log('[PLEDGE] Certificate Number:', pledgeResult.certificate_number);

      // Success - now send email via Edge Function with token validation
      let emailStatus = 'sent';
      try {
        const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
        const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

        // Extract email token from server response (one-time use, 5-minute expiry)
        const emailToken = pledgeResult.email_token;

        if (!emailToken || !pledgeResult.certificate_number) {
          // No token means this is a duplicate submission - email already sent
          emailStatus = 'duplicate';
          console.log('[PLEDGE] No email token (duplicate submission or existing pledge)');
          console.log('[PLEDGE] Skipping email send - certificate may have been emailed previously');
        } else {
          console.log('[PLEDGE] Calling Edge Function with validation token');
          console.log('[PLEDGE] Certificate Number:', pledgeResult.certificate_number);

          // Send only certificateNumber and emailToken
          // Email and fullName come from server validation, NOT from client
          const payload = JSON.stringify({
            certificateNumber: pledgeResult.certificate_number,
            emailToken: emailToken,
          });

          let emailResponse = await fetch('/api/send-pledge-certificate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: payload,
          });

          // Fallback for local vite dev server where /api/* serverless routes aren't mounted
          if (emailResponse.status === 404 || emailResponse.status === 405) {
            emailResponse = await fetch(
              `${supabaseUrl}/functions/v1/send-pledge-certificate`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  ...(supabaseAnonKey ? { Authorization: `Bearer ${supabaseAnonKey}` } : {}),
                },
                body: payload,
              }
            );
          }

          console.log('[PLEDGE] Edge Function response status:', emailResponse.status);

          if (!emailResponse.ok) {
            emailStatus = 'failed';
            const errorData = await emailResponse.json().catch(() => ({}));
            console.error('[PLEDGE] Email function returned error:', emailResponse.status, errorData);
            console.warn('[PLEDGE] Email sending failed, but pledge was created successfully');
          } else {
            const successData = await emailResponse.json();
            console.log('[PLEDGE] Email function succeeded:', successData);
          }
        }
      } catch (emailError) {
        emailStatus = 'failed';
        console.error('[PLEDGE] Error calling email function:', emailError);
        // Don't fail the entire pledge if email fails
      }

      success(emailStatus === 'duplicate' ? 'Pledge already recorded for this email' : 'Pledge created');

      reset();
      setCurrentStep(4); // Move to success screen

      // Pass only server-validated certificate number
      // Parent component can fetch full certificate data via get_certificate_by_number RPC if needed
      onSuccess({
        certificateNumber: pledgeResult.certificate_number,
        pledgedAt: pledgeResult.pledged_at,
        fullName: data.fullName,
        email: data.email,
        emailStatus,
      });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to create pledge';
      error(errorMessage, 5000);
      console.error('Pledge creation error:', err);
    } finally {
      setSubmitLoading(false);
    }
  };

  // Render progress indicator
  const renderProgressIndicator = () => {
    const steps = ['Your Details', 'Commitment', 'Review', 'Confirm'];
    return (
      <div className="mb-8 sm:mb-12">
        {/* Horizontal progress for desktop */}
        <div className="hidden sm:flex items-center justify-between">
          {steps.map((step, index) => {
            const stepNum = index + 1;
            const isCompleted = stepNum < currentStep;
            const isCurrent = stepNum === currentStep;

            return (
              <div key={step} className="flex items-center flex-1">
                {/* Step circle */}
                <div
                  className={`
                    w-10 h-10 rounded-full flex items-center justify-center font-medium text-sm tabular-nums
                    transition-colors duration-200
                    ${isCurrent
                      ? 'bg-[var(--color-primary)] text-[var(--text-inverse)] ring-4 ring-[var(--color-primary)]/20'
                      : isCompleted
                        ? 'bg-[var(--color-success)] text-[var(--text-inverse)]'
                        : 'bg-[var(--bg-surface)] border border-[var(--border-medium)] text-[var(--text-secondary)]'
                    }
                  `}
                >
                  {isCompleted ? (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  ) : stepNum}
                </div>

                {/* Connector line */}
                {index < steps.length - 1 && (
                  <div
                    className={`
                      flex-1 h-1 mx-2 rounded-full transition-colors duration-200
                      ${isCompleted ? 'bg-[var(--color-success)]' : 'bg-[var(--border-subtle)]'}
                    `}
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Mobile progress indicator */}
        <div className="sm:hidden flex items-center gap-2">
          <div className="flex-1 h-1 bg-[var(--bg-surface)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--color-primary)] transition-[width] duration-300"
              style={{ width: `${(currentStep / 4) * 100}%` }}
            />
          </div>
          <span className="text-xs font-medium tabular-nums text-[var(--text-secondary)] ml-2 min-w-fit">
            Step {currentStep}/4
          </span>
        </div>
      </div>
    );
  };

  // Render step 1: Personal details
  const renderStep1 = () => (
    <div className="space-y-6 animate-fadeInUp">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-[var(--text-primary)]">
          Your details
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Help us know more about you
        </p>
      </div>

      {/* Personal Information Section */}
      <div className="bg-[var(--bg-surface-secondary)]/50 rounded-xl p-5 border border-[var(--border-subtle)]">
        <h3 className="text-xs font-medium text-[var(--text-muted)] mb-4">
          Personal information
        </h3>

        {/* Full Name */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            नाम / Full Name <span className="text-[var(--color-danger)]">*</span>
          </label>
          <Input
            type="text"
            placeholder="Enter your full name"
            error={errors.fullName}
            register={register('fullName')}
            disabled={submitLoading}
          />
        </div>

        {/* Gender */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-2">
            लिंग / Gender <span className="text-[var(--color-danger)]">*</span>
          </label>
          <div className="flex flex-wrap gap-3">
            {['male', 'female', 'other'].map((option) => (
              <label key={option} className="inline-flex items-center gap-2 min-h-[40px] py-1.5 pr-2 cursor-pointer">
                <input
                  type="radio"
                  value={option}
                  {...register('gender')}
                  className="w-4 h-4 cursor-pointer"
                  disabled={submitLoading}
                />
                <span className="text-sm text-[var(--text-secondary)] capitalize">
                  {option === 'male' ? 'Male' : option === 'female' ? 'Female' : 'Other'}
                </span>
              </label>
            ))}
          </div>
          {errors.gender && (
            <p className="text-xs font-semibold text-[var(--color-danger)] mt-1">
              {errors.gender.message}
            </p>
          )}
        </div>

        {/* Date of Birth */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            जन्म तिथि / Date of Birth <span className="text-[var(--color-danger)]">*</span>
          </label>
          <input
            type="date"
            min={dobBounds.min}
            max={dobBounds.max}
            {...register('dateOfBirth')}
            disabled={submitLoading}
            className={`
              w-full px-3 py-2 rounded-lg border text-sm
              bg-[var(--bg-canvas)] text-[var(--text-primary)]
              border-[var(--border-medium)] focus:border-[var(--color-primary)] focus:ring-2
              focus:ring-[var(--color-primary)]/20 transition-colors disabled:opacity-50
            `}
          />
          {errors.dateOfBirth && (
            <p className="text-xs font-semibold text-[var(--color-danger)] mt-1">
              {errors.dateOfBirth.message}
            </p>
          )}
        </div>

        {/* Email */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            ईमेल / Email <span className="text-[var(--color-danger)]">*</span>
          </label>
          <Input
            type="email"
            placeholder="Enter your email address"
            error={errors.email}
            register={register('email')}
            disabled={submitLoading}
          />
        </div>

        {/* Mobile Number */}
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            मोबाइल / Mobile <span className="text-[var(--color-danger)]">*</span>
          </label>
          <Input
            type="tel"
            placeholder="10-digit mobile number"
            error={errors.mobileNumber}
            register={register('mobileNumber')}
            disabled={submitLoading}
          />
        </div>
      </div>

      {/* Location Section */}
      <div className="bg-[var(--bg-surface-secondary)]/50 rounded-xl p-5 border border-[var(--border-subtle)]">
        <h3 className="text-xs font-medium text-[var(--text-muted)] mb-4">
          Location
        </h3>

        {/* State */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            राज्य / State <span className="text-[var(--color-danger)]">*</span>
          </label>
          <select
            {...register('state', {
              onChange: () => {
                setValue('district', '', { shouldValidate: false });
                setValue('city', '', { shouldValidate: false });
              },
            })}
            disabled={submitLoading}
            className={`
              w-full px-3 py-2 rounded-lg border text-sm
              bg-[var(--bg-canvas)] text-[var(--text-primary)]
              border-[var(--border-medium)] focus:border-[var(--color-primary)] focus:ring-2
              focus:ring-[var(--color-primary)]/20 transition-colors disabled:opacity-50
            `}
          >
            <option value="">Select your state</option>
            {getIndianStates().map((state) => (
              <option key={state} value={state}>
                {state}
              </option>
            ))}
          </select>
          {errors.state && (
            <p className="text-xs font-semibold text-[var(--color-danger)] mt-1">
              {errors.state.message}
            </p>
          )}
        </div>

        {/* District */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            जिला / District <span className="text-[var(--color-danger)]">*</span>
          </label>
          <select
            {...register('district', {
              onChange: () => {
                setValue('city', '', { shouldValidate: false });
              },
            })}
            disabled={submitLoading || !selectedState}
            className={`
              w-full px-3 py-2 rounded-lg border text-sm
              bg-[var(--bg-canvas)] text-[var(--text-primary)]
              border-[var(--border-medium)] focus:border-[var(--color-primary)] focus:ring-2
              focus:ring-[var(--color-primary)]/20 transition-colors disabled:opacity-50
            `}
          >
            <option value="">Select your district</option>
            {availableDistricts.map((district) => (
              <option key={district} value={district}>
                {district}
              </option>
            ))}
          </select>
          {errors.district && (
            <p className="text-xs font-semibold text-[var(--color-danger)] mt-1">
              {errors.district.message}
            </p>
          )}
        </div>

        {/* City */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            शहर / City <span className="text-[var(--color-danger)]">*</span>
          </label>
          <select
            {...register('city')}
            disabled={submitLoading || !selectedState || !selectedDistrict}
            className={`
              w-full px-3 py-2 rounded-lg border text-sm
              bg-[var(--bg-canvas)] text-[var(--text-primary)]
              border-[var(--border-medium)] focus:border-[var(--color-primary)] focus:ring-2
              focus:ring-[var(--color-primary)]/20 transition-colors disabled:opacity-50
            `}
          >
            <option value="">
              {selectedDistrict ? 'Select your city' : 'Select district first'}
            </option>
            {availableCities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          {errors.city && (
            <p className="text-xs font-semibold text-[var(--color-danger)] mt-1">
              {errors.city.message}
            </p>
          )}
        </div>

        {/* Pincode */}
        <div>
          <label className="block text-xs font-semibold text-[var(--text-secondary)] mb-1">
            पिन कोड / Pin Code <span className="text-[var(--color-danger)]">*</span>
          </label>
          <Input
            type="text"
            placeholder="6-digit pin code"
            error={errors.pincode}
            register={register('pincode')}
            disabled={submitLoading}
          />
        </div>
      </div>
    </div>
  );

  // Render step 2: Commitment
  const renderStep2 = () => (
    <div className="space-y-6 animate-fadeInUp">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-[var(--text-primary)]">
          Your commitment matters
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Confirm your eligibility and pledge
        </p>
      </div>

      {/* Age Confirmation Card */}
      <div className="bg-[var(--bg-surface-secondary)]/40 rounded-xl p-5 border border-[var(--border-subtle)]">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-[var(--color-primary)]/10 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-[var(--color-primary)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold text-[var(--text-primary)] mb-1">Age & eligibility</h3>
                <p className="text-sm text-[var(--text-secondary)]">
                  I confirm that I am 18 years or older and in good health.
                </p>
              </div>
              <label className="flex items-center gap-3 cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  {...register('ageConfirmed')}
                  disabled={submitLoading}
                  className="w-5 h-5 rounded border-[var(--border-medium)] text-[var(--color-primary)] focus:ring-2 focus:ring-[var(--color-primary)] cursor-pointer"
                />
              </label>
            </div>
            {errors.ageConfirmed && (
              <p className="text-xs font-medium text-[var(--color-danger)] mt-2">
                {errors.ageConfirmed.message}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Pledge Confirmation Card */}
      <div className="bg-[var(--bg-surface-secondary)]/40 rounded-xl p-5 border border-[var(--border-subtle)]">
        <div className="flex items-start gap-4">
          <div className="w-10 h-10 rounded-lg bg-[var(--color-success)]/10 flex items-center justify-center flex-shrink-0">
            <svg className="w-4 h-4 text-[var(--color-success)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
          <div className="flex-1">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="font-semibold text-[var(--text-primary)] mb-1">Blood donation pledge</h3>
                <p className="text-sm text-[var(--text-secondary)]">
                  I pledge to donate blood when I am eligible and able to do so.
                </p>
              </div>
              <label className="flex items-center gap-3 cursor-pointer flex-shrink-0">
                <input
                  type="checkbox"
                  {...register('pledgeConfirmed')}
                  disabled={submitLoading}
                  className="w-5 h-5 rounded border-[var(--border-medium)] text-[var(--color-success)] focus:ring-2 focus:ring-[var(--color-success)] cursor-pointer"
                />
              </label>
            </div>
            {errors.pledgeConfirmed && (
              <p className="text-xs font-medium text-[var(--color-danger)] mt-2">
                {errors.pledgeConfirmed.message}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Inspirational Message */}
      <div className="text-center py-2">
        <p className="text-sm font-medium text-[var(--text-secondary)]">
          Small actions create big change
        </p>
      </div>

      {/* Disclaimer */}
      <p className="text-xs text-[var(--text-muted)] leading-relaxed py-3 px-4 bg-[var(--bg-surface-secondary)] rounded-lg border border-[var(--border-subtle)]">
        This pledge is a voluntary commitment to donate blood. Actual donation eligibility depends on medical criteria determined at the time of donation.
      </p>
    </div>
  );

  // Render step 3: Review
  const renderStep3 = () => (
    <div className="space-y-6 animate-fadeInUp">
      <div className="space-y-2">
        <h2 className="text-2xl font-semibold text-[var(--text-primary)]">
          Review your pledge
        </h2>
        <p className="text-sm text-[var(--text-secondary)]">
          Verify your information before submission
        </p>
      </div>

      {/* Personal Details */}
      <div className="bg-[var(--bg-surface)] rounded-xl p-6 border border-[var(--border-subtle)]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-medium text-[var(--text-muted)]">
            Personal details
          </h3>
          <button
            type="button"
            onClick={() => setCurrentStep(1)}
            className="text-xs font-medium text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] transition-colors cursor-pointer"
          >
            Edit
          </button>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">Full name</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">{formData.fullName}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">Gender</p>
            <p className="text-sm font-medium text-[var(--text-primary)] capitalize">{formData.gender}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">Date of birth</p>
            <p className="text-sm font-medium tabular-nums text-[var(--text-primary)]">
              {formData.dateOfBirth ? new Date(formData.dateOfBirth).toLocaleDateString() : '-'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">Email</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">{formData.email}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">Mobile</p>
            <p className="text-sm font-medium tabular-nums text-[var(--text-primary)]">{formData.mobileNumber}</p>
          </div>
        </div>
      </div>

      {/* Location Details */}
      <div className="bg-[var(--bg-surface)] rounded-xl p-6 border border-[var(--border-subtle)]">
        <h3 className="text-xs font-medium text-[var(--text-muted)] mb-4">
          Location
        </h3>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">State</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">{formData.state}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">District</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">{formData.district}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">City</p>
            <p className="text-sm font-medium text-[var(--text-primary)]">{formData.city}</p>
          </div>
          <div>
            <p className="text-xs text-[var(--text-muted)] mb-1">Pin code</p>
            <p className="text-sm font-medium tabular-nums text-[var(--text-primary)]">{formData.pincode}</p>
          </div>
        </div>
      </div>

      {/* Commitment Confirmation */}
      <div className="bg-[var(--bg-surface)] rounded-xl p-6 border border-[var(--border-subtle)]">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-xs font-medium text-[var(--text-muted)]">
            Commitment
          </h3>
          <button
            type="button"
            onClick={() => setCurrentStep(2)}
            className="text-xs font-medium text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] transition-colors cursor-pointer"
          >
            Edit
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-full bg-[var(--color-primary)] flex items-center justify-center flex-shrink-0">
              <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <span className="text-sm text-[var(--text-secondary)]">Age confirmation verified</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-4 h-4 rounded-full bg-[var(--color-primary)] flex items-center justify-center flex-shrink-0">
              <svg className="w-2.5 h-2.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </span>
            <span className="text-sm text-[var(--text-secondary)]">Pledge commitment confirmed</span>
          </div>
        </div>
      </div>

      {/* Privacy Message */}
      <div className="text-center text-xs text-[var(--text-muted)]">
        <p>Your information is secure and will only be used for LifeLink services.</p>
      </div>
    </div>
  );

  // Main form
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">
      {/* Progress Indicator */}
      {renderProgressIndicator()}

      {/* Step Content */}
      <div>
        {currentStep === 1 && renderStep1()}
        {currentStep === 2 && renderStep2()}
        {currentStep === 3 && renderStep3()}
      </div>

      {/* Navigation Buttons */}
      <div className="flex gap-3 justify-between pt-6 border-t border-[var(--border-subtle)]">
        <Button
          type="button"
          variant="secondary"
          onClick={handlePreviousStep}
          disabled={currentStep === 1 || submitLoading}
          className="flex-1 inline-flex items-center justify-center gap-1.5"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Back</span>
        </Button>

        {currentStep < 3 ? (
          <Button
            type="button"
            variant="primary"
            onClick={handleNextStep}
            disabled={submitLoading}
            className="flex-1 inline-flex items-center justify-center gap-1.5"
          >
            <span>Next</span>
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </Button>
        ) : (
          <Button
            type="submit"
            variant="primary"
            loading={submitLoading}
            disabled={submitLoading}
            className="flex-1 inline-flex items-center justify-center gap-1.5"
          >
            <span>Submit my pledge</span>
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="5" y1="12" x2="19" y2="12" />
              <polyline points="12 5 19 12 12 19" />
            </svg>
          </Button>
        )}
      </div>

      {/* CSS for animations */}
      <style>{`
        @keyframes fadeInUp {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fadeInUp {
          animation: fadeInUp 0.3s ease-out;
        }

        @media (prefers-reduced-motion: reduce) {
          .animate-fadeInUp {
            animation: none;
          }
        }
      `}</style>
    </form>
  );
};
