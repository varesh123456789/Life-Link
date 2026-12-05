import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DonorRegistrationForm } from '../components/auth/DonorRegistrationForm';
import { RequesterRegistrationForm } from '../components/auth/RequesterRegistrationForm';
import { OrganizerRegistrationForm } from '../components/auth/OrganizerRegistrationForm';
import { AuthFlowShell } from '../components/auth/AuthFlowShell';

export const RegisterPage = () => {
  const [selectedRole, setSelectedRole] = useState('');

  const roles = [
    {
      value: 'Donor',
      title: 'Blood Donor',
      description: 'Register as a voluntary donor to receive emergency match alerts and save lives.',
    },
    {
      value: 'Requester',
      title: 'Blood Requester',
      description: 'Explore verified blood banks and request urgent donor assistance for patients.',
    },
    {
      value: 'Organizer',
      title: 'Camp Organizer',
      description: 'Create and manage blood donation camps and track donor attendance (camps require admin verification before going live).',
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
          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] p-7 sm:p-10">
            <div className="text-center max-w-lg mx-auto mb-10">
              <span className="text-xs uppercase font-bold tracking-widest text-[var(--color-primary)] mb-2 block">
                Join the National Network
              </span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--text-primary)]">
                Choose Your Account Role
              </h1>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-2">
                Select how you would like to participate in LifeLink's healthcare ecosystem.
              </p>
            </div>

            {/* Role Selection Cards */}
            <div className="grid md:grid-cols-3 gap-5">
              {roles.map((role) => (
                <button
                  key={role.value}
                  onClick={() => setSelectedRole(role.value)}
                  className="bg-[var(--bg-surface-secondary)]/60 border border-[var(--border-subtle)] hover:border-[var(--color-primary)] hover:bg-[var(--bg-surface-hover)] rounded-2xl p-6 transition-colors duration-200 text-left group flex flex-col justify-between hover:shadow-[var(--card-shadow-hover)] cursor-pointer"
                >
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors mb-2">
                      {role.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                      {role.description}
                    </p>
                  </div>

                  <div className="mt-6 pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs font-bold text-[var(--color-primary)]">
                    <span>Get Started</span>
                    <span className="group-hover:translate-x-1 transition-transform">→</span>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-10 text-center pt-6 border-t border-[var(--border-subtle)]">
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                Already have an account?{' '}
                <Link to="/login" className="text-[var(--color-primary)] font-bold hover:underline">
                  Sign in here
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
