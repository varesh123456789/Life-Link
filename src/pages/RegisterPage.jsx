import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DonorRegistrationForm } from '../components/auth/DonorRegistrationForm';
import { RequesterRegistrationForm } from '../components/auth/RequesterRegistrationForm';
import { ThemeToggle } from '../components/common/ThemeToggle';

export const RegisterPage = () => {
  const [selectedRole, setSelectedRole] = useState('');

  const roles = [
    {
      value: 'Donor',
      title: 'Blood Donor',
      tagline: 'Life Saver',
      badgeClass: 'app-status-success',
      iconColor: 'text-[var(--color-success)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7" stroke="currentColor" strokeWidth="2">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
      ),
      description: 'Register as a voluntary donor to receive emergency match alerts and save lives.',
    },
    {
      value: 'Requester',
      title: 'Blood Requester',
      tagline: 'Emergency Patient',
      badgeClass: 'app-status-info',
      iconColor: 'text-[var(--color-info)]',
      icon: (
        <svg viewBox="0 0 24 24" fill="none" className="w-7 h-7" stroke="currentColor" strokeWidth="2">
          <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
          <path d="M12 9v6m-3-3h6" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ),
      description: 'Explore verified blood banks and request urgent donor assistance for patients.',
    },
  ];

  const renderForm = () => {
    switch (selectedRole) {
      case 'Donor':
        return <DonorRegistrationForm onBack={() => setSelectedRole('')} />;
      case 'Requester':
        return <RequesterRegistrationForm onBack={() => setSelectedRole('')} />;
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between transition-colors duration-200">

      {/* Top Bar */}
      <header className="p-4 sm:p-6 flex items-center justify-between max-w-6xl mx-auto w-full z-10">
        <Link to="/" className="flex items-center space-x-3 group focus:outline-none">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#B91C1C] to-[#7F1D1D] p-0.5 flex items-center justify-center group-hover:scale-105 transition-transform">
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

      {/* Main Registration Experience */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 relative z-10">
        <div className="max-w-4xl w-full">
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

              {/* 2 Role Selection Cards */}
              <div className="grid md:grid-cols-2 gap-5">
                {roles.map((role) => (
                  <button
                    key={role.value}
                    onClick={() => setSelectedRole(role.value)}
                    className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--color-primary)] rounded-2xl p-6 transition-colors duration-200 text-left group flex flex-col justify-between hover:shadow-[var(--card-shadow-hover)] cursor-pointer"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className={`w-12 h-12 rounded-lg bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex items-center justify-center group-hover:scale-105 transition-transform ${role.iconColor}`}>
                          {role.icon}
                        </div>
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${role.badgeClass}`}>
                          {role.tagline}
                        </span>
                      </div>

                      <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--color-primary)] transition-colors mb-2">
                        {role.title}
                      </h3>
                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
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

              <div className="mt-10 text-center pt-6 border-t border-[var(--border-subtle)] space-y-3">
                <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                  Already have an account?{' '}
                  <Link to="/login" className="text-[var(--color-primary)] font-bold hover:underline">
                    Sign in here
                  </Link>
                </p>
                <div>
                  <Link to="/" className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors">
                    ← Back to Homepage
                  </Link>
                </div>
              </div>

            </div>
          ) : (
            <div>
              {renderForm()}
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 text-center text-xs text-[var(--text-muted)] z-10">
        © {new Date().getFullYear()} LifeLink. National Emergency Blood Donation Network.
      </footer>
    </div>
  );
};
