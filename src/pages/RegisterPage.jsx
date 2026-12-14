import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DonorRegistrationForm } from '../components/auth/DonorRegistrationForm';
import { RequesterRegistrationForm } from '../components/auth/RequesterRegistrationForm';
import { OrganizerRegistrationForm } from '../components/auth/OrganizerRegistrationForm';
import { AuthFlowShell } from '../components/auth/AuthFlowShell';

const ROLE_ICONS = {
  Donor: (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
    </svg>
  ),
  Requester: (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  ),
  Organizer: (
    <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  ),
};

export const RegisterPage = () => {
  const [selectedRole, setSelectedRole] = useState('');

  const roles = [
    {
      value: 'Donor',
      title: 'Blood donor',
      description: 'Receive local emergency match alerts, manage availability, and track your 90-day donation cooldown.',
      action: 'Continue as donor',
    },
    {
      value: 'Requester',
      title: 'Blood requester',
      description: 'Check hospital stock by component and broadcast verified requisitions to compatible local donors.',
      action: 'Continue as requester',
    },
    {
      value: 'Organizer',
      title: 'Camp organizer',
      description: 'Publish local blood donation camps (admin verification required) and log donor attendance.',
      action: 'Continue as organizer',
    },
  ];

  const renderForm = () => {
    switch (selectedRole) {
      case 'Donor':
        return <DonorRegistrationForm onBack={() => setSelectedRole('')} />;
      case 'Requester':
        return <RequesterRegistrationForm onBack={() => setSelectedRole('')} />;
      case 'Organizer':
        return <OrganizerRegistrationForm onBack={() => setSelectedRole('')} />;
      default:
        return null;
    }
  };

  return (
    <AuthFlowShell>
      <div className="max-w-5xl w-full">
        {!selectedRole ? (
          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-6 sm:p-8">
            <div className="text-center max-w-md mx-auto mb-8">
              <p className="text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Create a LifeLink account
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                Choose your account role
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-2">
                Select the portal that matches how you use LifeLink
              </p>
            </div>

            {/* Role Selection Cards */}
            <div className="grid md:grid-cols-3 gap-4">
              {roles.map((role) => (
                <button
                  key={role.value}
                  type="button"
                  onClick={() => setSelectedRole(role.value)}
                  className="bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] rounded-xl p-5 sm:p-6 transition-colors duration-200 text-left group flex flex-col justify-between cursor-pointer"
                >
                  <div>
                    <div className="w-9 h-9 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] group-hover:text-[var(--color-primary)] flex items-center justify-center mb-4 transition-colors">
                      {ROLE_ICONS[role.value]}
                    </div>
                    <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1.5">
                      {role.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {role.description}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors">
                    <span>{role.action}</span>
                    <svg className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <line x1="5" y1="12" x2="19" y2="12" />
                      <polyline points="12 5 19 12 12 19" />
                    </svg>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-8 text-center pt-6 border-t border-[var(--border-subtle)]">
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Already have an account?{' '}
                <Link to="/login" className="text-[var(--color-primary)] font-semibold hover:underline underline-offset-2">
                  Sign in
                </Link>
              </p>
            </div>
          </div>
        ) : (
          <div>
            {renderForm()}
          </div>
        )}
      </div>
    </AuthFlowShell>
  );
};
