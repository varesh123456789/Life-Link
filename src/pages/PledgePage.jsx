import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { HomeNav } from '../components/homepage/HomeNav';
import { HomeFooter } from '../components/homepage/HomeFooter';
import { PledgeFormMultiStep } from '../components/pledge/PledgeFormMultiStep';

/**
 * PledgePage
 *
 * Blood Donation Pledge landing page with multi-step form and success state.
 * Public route - no authentication required.
 */
export const PledgePage = () => {
  const navigate = useNavigate();
  const [pledgeSuccess, setPledgeSuccess] = useState(null);
  const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);

  const handlePledgeSuccess = (pledgeData) => {
    setShowSuccessAnimation(true);
    setTimeout(() => {
      setPledgeSuccess(pledgeData);
    }, 100);
  };

  const handleViewCertificate = () => {
    if (pledgeSuccess?.certificateNumber) {
      navigate(`/pledge/certificate/${pledgeSuccess.certificateNumber}`);
    }
  };

  const handleStartNew = () => {
    setPledgeSuccess(null);
    setShowSuccessAnimation(false);
  };

  if (pledgeSuccess) {
    return (
      <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <HomeNav />

        <main className="flex-1 w-full max-w-content-fluid mx-auto px-[var(--layout-gutter)] py-16 sm:py-24">
          <div className={`max-w-2xl mx-auto text-center space-y-8 transition-all duration-700 ${
            showSuccessAnimation ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
          }`}>
            {/* Animated Success Icon */}
            <div className="flex justify-center">
              <div className="relative w-24 h-24">
                {/* Outer rings */}
                <div className="absolute inset-0 rounded-full bg-[var(--color-primary)]/5 animate-pulse" />
                <div className="absolute inset-2 rounded-full border-2 border-[var(--color-primary)]/20 animate-spin" style={{ animationDuration: '3s' }} />

                {/* Main circle */}
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[var(--color-primary)]/20 to-[var(--color-primary)]/10 border-2 border-[var(--color-primary)] flex items-center justify-center">
                  <svg
                    className="w-12 h-12 text-[var(--color-primary)] animate-bounce"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
              </div>
            </div>

            {/* Success Message */}
            <div className="space-y-4">
              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
                Your Pledge Is
                <br />
                <span className="bg-gradient-to-r from-[var(--color-primary)] to-[#dc2626] bg-clip-text text-transparent">
                  Complete ❤️
                </span>
              </h1>
              <p className="text-lg text-[var(--text-secondary)] leading-relaxed">
                Thank you, <strong>{pledgeSuccess.fullName}</strong>.
              </p>
              <p className="text-base text-[var(--text-secondary)] leading-relaxed max-w-lg mx-auto">
                Your commitment to donate blood has been recorded. Every pledge brings us closer to ensuring no one faces a blood shortage.
              </p>
            </div>

            {/* Certificate Number Card */}
            <div className="relative py-8 px-6 bg-gradient-to-br from-[var(--color-primary)]/10 via-[var(--bg-surface)] to-[var(--bg-surface-secondary)] rounded-xl border border-[var(--color-primary)]/30 shadow-lg">
              {/* Decorative elements */}
              <div className="absolute top-4 right-4 w-1 h-1 rounded-full bg-[var(--color-primary)] opacity-50" />
              <div className="absolute bottom-4 left-4 w-1 h-1 rounded-full bg-[var(--color-primary)] opacity-50" />

              <p className="text-xs font-semibold tracking-widest uppercase text-[var(--text-muted)] mb-3">
                Certificate Number
              </p>
              <p className="text-2xl font-mono font-bold text-[var(--text-primary)] tracking-wider">
                {pledgeSuccess.certificateNumber}
              </p>
              <p className="text-xs text-[var(--text-muted)] mt-3">
                Save this number for your records
              </p>
            </div>

            {/* Email Confirmation */}
            <div className="bg-[var(--bg-surface-secondary)]/50 rounded-lg py-4 px-4 border border-[var(--border-subtle)]">
              <p className="text-sm text-[var(--text-secondary)]">
                We've sent your certificate link to
              </p>
              <p className="text-sm font-semibold text-[var(--text-primary)] mt-1">
                {pledgeSuccess.email}
              </p>
            </div>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
              <button
                type="button"
                onClick={handleViewCertificate}
                className="px-6 py-3 rounded-lg text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-all duration-300 hover:shadow-lg hover:shadow-[var(--color-primary)]/20 cursor-pointer flex items-center justify-center gap-2"
              >
                <span>View My Certificate</span>
                <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-6 py-3 rounded-lg text-sm font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer"
              >
                Back to LifeLink
              </button>
            </div>

            {/* Make Another Pledge */}
            <div className="pt-8 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={handleStartNew}
                className="text-sm font-semibold text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] transition-colors"
              >
                Make another pledge
              </button>
            </div>
          </div>
        </main>

        <HomeFooter />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <HomeNav />

      <main className="flex-1 w-full max-w-content-fluid mx-auto px-[var(--layout-gutter)] py-12 sm:py-20">
        <div className="max-w-3xl mx-auto">
          {/* Header */}
          <div className="mb-12 space-y-3">
            <div className="inline-flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
              <span className="text-[11px] font-semibold tracking-widest uppercase text-[var(--text-muted)]">
                Make Your Promise Count
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight">
              I pledge to donate
              <br />
              <span className="text-[var(--color-primary)]">blood.</span>
            </h1>

            <p className="text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl">
              Your decision today could become someone else's second chance. Take the pledge in just 3 steps.
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-[var(--bg-surface)] rounded-2xl border border-[var(--border-subtle)] shadow-[var(--card-shadow)] p-6 sm:p-10">
            <PledgeFormMultiStep onSuccess={handlePledgeSuccess} />
          </div>

          {/* Footer Message */}
          <div className="mt-8 text-center">
            <p className="text-xs text-[var(--text-muted)]">
              Your information is secure and encrypted. LifeLink respects your privacy.
            </p>
          </div>
        </div>
      </main>

      <HomeFooter />
    </div>
  );
};
