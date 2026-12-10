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
  const [lookupCertNumber, setLookupCertNumber] = useState('');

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

  const handleCertificateLookup = (e) => {
    e.preventDefault();
    const cleaned = lookupCertNumber.trim();
    if (cleaned) {
      navigate(`/pledge/certificate/${encodeURIComponent(cleaned)}`);
    }
  };

  const handleStartNew = () => {
    setPledgeSuccess(null);
    setShowSuccessAnimation(false);
  };

  const renderLookupForm = (inputId, label) => (
    <form
      onSubmit={handleCertificateLookup}
      className="py-5 px-6 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] space-y-3 text-left"
    >
      <label
        htmlFor={inputId}
        className="block text-xs font-medium text-[var(--text-muted)]"
      >
        {label}
      </label>
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          id={inputId}
          type="text"
          value={lookupCertNumber}
          onChange={(e) => setLookupCertNumber(e.target.value)}
          placeholder="e.g. LL-PLEDGE-000001-45cf14f2"
          className="flex-1 px-3.5 py-2.5 rounded-lg text-sm font-mono bg-[var(--bg-canvas)] text-[var(--text-primary)] border border-[var(--border-medium)] focus:outline-none focus:border-[var(--color-primary)]"
        />
        <button
          type="submit"
          disabled={!lookupCertNumber.trim()}
          className="px-5 py-2.5 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] disabled:opacity-50 transition-colors cursor-pointer"
        >
          Open certificate
        </button>
      </div>
    </form>
  );

  if (pledgeSuccess) {
    const hasCertificateNumber = Boolean(pledgeSuccess.certificateNumber);
    const isDuplicate = !hasCertificateNumber || pledgeSuccess.emailStatus === 'duplicate';
    const emailDelivered = pledgeSuccess.emailStatus === 'sent';

    return (
      <div className="min-h-screen flex flex-col justify-between bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <HomeNav />

        <main className="flex-1 w-full max-w-content-fluid mx-auto px-[var(--layout-gutter)] py-16 sm:py-24">
          <div className={`max-w-2xl mx-auto text-center space-y-8 transition-[opacity,transform] duration-300 ${
            showSuccessAnimation ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
          }`}>
            {/* Success Icon */}
            <div className="flex justify-center">
              <div className="w-16 h-16 rounded-full bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] flex items-center justify-center">
                <svg
                  className="w-7 h-7 text-[var(--color-primary)]"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </div>
            </div>

            {/* Success Message */}
            <div className="space-y-4">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[var(--text-primary)]">
                {isDuplicate ? 'Pledge already recorded' : 'Your pledge is complete'}
              </h1>
              <p className="text-lg text-[var(--text-secondary)] leading-relaxed">
                Thank you, <span className="font-semibold text-[var(--text-primary)]">{pledgeSuccess.fullName}</span>.
              </p>
              <p className="text-base text-[var(--text-secondary)] leading-relaxed max-w-lg mx-auto">
                {isDuplicate
                  ? 'A pledge with this email is already registered in LifeLink. To protect privacy, existing certificate numbers are not re-issued on duplicate submissions.'
                  : 'Your commitment to donate blood has been recorded. Every pledge brings us closer to ensuring no one faces a blood shortage.'}
              </p>
            </div>

            {/* Certificate Number Card or Lookup */}
            {hasCertificateNumber ? (
              <>
                <div className="py-8 px-6 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)]">
                  <p className="text-xs font-medium text-[var(--text-muted)] mb-2">
                    Certificate number
                  </p>
                  <p className="text-2xl font-mono font-semibold tabular-nums text-[var(--text-primary)]">
                    {pledgeSuccess.certificateNumber}
                  </p>
                  <p className="text-xs text-[var(--text-muted)] mt-3">
                    Save this number for your records
                  </p>
                </div>

                {/* Honest Email Confirmation */}
                <div className="bg-[var(--bg-surface-secondary)]/50 rounded-xl py-4 px-4 border border-[var(--border-subtle)]">
                  {emailDelivered ? (
                    <>
                      <p className="text-sm text-[var(--text-secondary)]">
                        We've sent your certificate link to
                      </p>
                      <p className="text-sm font-medium text-[var(--text-primary)] mt-1">
                        {pledgeSuccess.email}
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-[var(--text-secondary)]">
                      Your certificate is ready right now using{' '}
                      <span className="font-medium text-[var(--text-primary)]">View my certificate</span>{' '}
                      below. Email delivery is unavailable for this address right now.
                    </p>
                  )}
                </div>
              </>
            ) : (
              renderLookupForm(
                'lookup-certificate-duplicate',
                'Already have your certificate number? Open it directly:'
              )
            )}

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
              {hasCertificateNumber && (
                <button
                  type="button"
                  onClick={handleViewCertificate}
                  className="px-6 py-3 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>View my certificate</span>
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-6 py-3 rounded-lg text-sm font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer"
              >
                Back to LifeLink
              </button>
            </div>

            {/* Make Another Pledge */}
            <div className="pt-8 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={handleStartNew}
                className="text-sm font-medium text-[var(--color-primary)] hover:text-[var(--color-primary-hover)] transition-colors cursor-pointer"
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

      <main className="flex-1 w-full max-w-content-fluid mx-auto px-[var(--layout-gutter)] pt-24 pb-12 sm:pt-28 sm:pb-20">
        <div className="max-w-3xl mx-auto">
          {/* Header */}
          <div className="mb-10 space-y-3">
            <div className="inline-flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--color-primary)]" />
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Make your promise count
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight leading-tight">
              I pledge to donate
              <br />
              <span className="text-[var(--color-primary)]">blood</span>
            </h1>

            <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl">
              Your decision today could become someone else's second chance. Take the pledge in 4 quick steps.
            </p>
          </div>

          {/* Form Card */}
          <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] p-6 sm:p-10">
            <PledgeFormMultiStep onSuccess={handlePledgeSuccess} />
          </div>

          {/* Certificate Lookup */}
          <div className="mt-6">
            {renderLookupForm(
              'lookup-certificate-main',
              'Already pledged? Enter your certificate number to view or save it:'
            )}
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
