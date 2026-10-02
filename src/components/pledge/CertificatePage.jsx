import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabaseClient';
import { HomeNav } from '../homepage/HomeNav';
import { HomeFooter } from '../homepage/HomeFooter';

/**
 * CertificatePage
 *
 * Premium horizontal digital certificate display page. Shows pledge certificate without exposing email.
 * Route: /pledge/certificate/:certificateNumber
 */
export const CertificatePage = () => {
  const { certificateNumber } = useParams();
  const navigate = useNavigate();
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const fetchCertificate = async () => {
      if (!certificateNumber) {
        setError('Certificate number is missing');
        setLoading(false);
        return;
      }

      try {
        // Call secure RPC that returns only safe public fields
        // This prevents direct table access and enforces 4-field boundary at DB level
        const { data, error: queryError } = await supabase
          .rpc('get_certificate_by_number', {
            cert_number: certificateNumber
          });

        if (queryError) {
          console.error('RPC error:', queryError);
          throw queryError;
        }

        if (!data || data.length === 0) {
          // No certificate found
          setError('Certificate not found');
        } else {
          // RPC returns array, take first result
          setCertificate(data[0] || data);
        }
      } catch (err) {
        console.error('Error fetching certificate:', err);
        setError('Failed to load certificate');
      } finally {
        setLoading(false);
      }
    };

    fetchCertificate();
  }, [certificateNumber]);

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <HomeNav />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-4">
            <div className="w-12 h-12 border-4 border-[var(--border-subtle)] border-t-[var(--color-primary)] rounded-full animate-spin mx-auto" />
            <p className="text-[var(--text-secondary)]">Loading certificate...</p>
          </div>
        </main>
        <HomeFooter />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <HomeNav />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-6 max-w-md mx-auto px-4">
            <div className="space-y-2">
              <p className="text-lg font-semibold text-[var(--color-danger)]">{error}</p>
              <p className="text-sm text-[var(--text-secondary)]">
                We couldn't find a LifeLink pledge certificate with that certificate number.
              </p>
            </div>
            <button
              onClick={() => navigate('/')}
              className="px-6 py-3 rounded-lg text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors cursor-pointer"
            >
              Return to LifeLink
            </button>
          </div>
        </main>
        <HomeFooter />
      </div>
    );
  }

  if (!certificate) {
    return (
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        <HomeNav />
        <main className="flex-1 flex items-center justify-center">
          <div className="text-center space-y-6">
            <p className="text-[var(--text-secondary)]">Certificate not found</p>
            <button
              onClick={() => navigate('/')}
              className="px-6 py-3 rounded-lg text-sm font-semibold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors"
            >
              Return to LifeLink
            </button>
          </div>
        </main>
        <HomeFooter />
      </div>
    );
  }

  const pledgeDate = new Date(certificate.pledged_at);
  const formattedDate = pledgeDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <HomeNav />

      <main className="flex-1 w-full max-w-full mx-auto px-[var(--layout-gutter)] py-6 sm:py-12 print:p-0 print:m-0">
        <div className="space-y-6 print:space-y-0">
          {/* Print/Save Button */}
          <div className="flex justify-end gap-3 print:hidden">
            <button
              onClick={handlePrint}
              className="px-4 py-2 rounded-lg text-sm font-semibold bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer flex items-center gap-2"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="6 9 6 2 18 2 18 9" />
                <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                <rect x="6" y="14" width="12" height="8" />
              </svg>
              Print / Save
            </button>
          </div>

          {/* Certificate Container - Horizontal/Landscape */}
          <div className="flex justify-center print:justify-start print:w-full">
            <div className="w-full max-w-full sm:max-w-5xl print:max-w-none px-2 sm:px-0">
              {/* Horizontal Landscape Certificate */}
              <div
                className="relative bg-white text-[#1a1a1a] rounded-2xl border-2 border-[var(--color-primary)] shadow-2xl print:shadow-none print:border-2 print:rounded-none print:m-0"
                style={{
                  aspectRatio: '16/10',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '2rem 1.5rem',
                  maxWidth: '100%',
                  width: '100%',
                }}
              >
                {/* Decorative corners */}
                <div className="absolute top-6 left-6 w-6 h-6 border-l-2 border-t-2 border-[var(--color-primary)]/40" />
                <div className="absolute top-6 right-6 w-6 h-6 border-r-2 border-t-2 border-[var(--color-primary)]/40" />
                <div className="absolute bottom-6 left-6 w-6 h-6 border-l-2 border-b-2 border-[var(--color-primary)]/40" />
                <div className="absolute bottom-6 right-6 w-6 h-6 border-r-2 border-b-2 border-[var(--color-primary)]/40" />

                {/* Decorative top line */}
                <div className="absolute top-0 left-1/2 transform -translate-x-1/2 w-3/4 h-1 bg-gradient-to-r from-transparent via-[var(--color-primary)]/30 to-transparent rounded-full" />

                {/* Decorative bottom line */}
                <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 w-3/4 h-1 bg-gradient-to-r from-transparent via-[var(--color-primary)]/30 to-transparent rounded-full" />

                {/* Top Section: Logo + Title */}
                <div className="flex items-center justify-between gap-4">
                  {/* Left: Logo */}
                  <div className="flex-shrink-0">
                    <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[var(--color-primary)]/10 border border-[var(--color-primary)]/30">
                      <span className="text-2xl">❤️</span>
                    </div>
                  </div>

                  {/* Center: Main Title */}
                  <div className="flex-1 text-center">
                    <div className="text-[var(--color-primary)] text-xs font-bold tracking-widest uppercase mb-2">
                      Blood Donation Pledge
                    </div>
                    <h1 className="text-3xl sm:text-4xl font-extrabold text-[#1a1a1a] tracking-tight">
                      Certificate
                    </h1>
                  </div>

                  {/* Right: Seal/Badge */}
                  <div className="flex-shrink-0 flex flex-col items-center">
                    <div className="w-14 h-14 rounded-full border-2 border-[var(--color-primary)]/30 flex items-center justify-center relative">
                      <div className="text-xl">✓</div>
                      {/* Animated seal lines */}
                      <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[var(--color-primary)]/10 border-r-[var(--color-primary)]/10" />
                    </div>
                    <span className="text-[10px] font-semibold uppercase text-[var(--color-primary)]/60 mt-1">Official</span>
                  </div>
                </div>

                {/* Middle Section: Recognition Text */}
                <div className="text-center space-y-3">
                  <p className="text-xs font-medium text-[#737373] tracking-widest uppercase">
                    This certificate recognizes
                  </p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-[#1a1a1a] tracking-tight">
                    {certificate.full_name}
                  </p>
                  <p className="text-xs text-[#737373] leading-relaxed max-w-2xl mx-auto">
                    for making a voluntary commitment to donate blood whenever eligible and able
                  </p>
                </div>

                {/* Bottom Section: Details */}
                <div className="grid grid-cols-3 gap-4 pt-2 border-t border-[var(--color-primary)]/10">
                  {/* Left: Certificate Number */}
                  <div className="text-left">
                    <p className="text-[10px] font-bold text-[var(--color-primary)]/60 tracking-widest uppercase mb-1">
                      Certificate No.
                    </p>
                    <p className="text-sm font-mono font-bold text-[#1a1a1a]">
                      {certificate.certificate_number}
                    </p>
                  </div>

                  {/* Center: Location & Date */}
                  <div className="text-center space-y-2">
                    {certificate.city && (
                      <div>
                        <p className="text-[10px] font-bold text-[var(--color-primary)]/60 tracking-widest uppercase mb-1">
                          From
                        </p>
                        <p className="text-sm font-semibold text-[#525252]">{certificate.city}</p>
                      </div>
                    )}
                  </div>

                  {/* Right: Pledged On */}
                  <div className="text-right">
                    <p className="text-[10px] font-bold text-[var(--color-primary)]/60 tracking-widest uppercase mb-1">
                      Pledged On
                    </p>
                    <p className="text-sm font-semibold text-[#525252]">{formattedDate}</p>
                  </div>
                </div>

                {/* Tagline at bottom */}
                <div className="text-center space-y-1 border-t border-[var(--color-primary)]/10 pt-2">
                  <p className="text-xs font-semibold text-[#1a1a1a] tracking-wide">
                    Every Blood Has a Destination.
                  </p>
                  <p className="text-[10px] text-[#737373]">
                    LifeLink — Connecting people to blood when it matters
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Print-specific styles with proper page setup */}
          <style>{`
            @page {
              size: landscape;
              margin: 0;
            }

            @media print {
              * {
                margin: 0;
                padding: 0;
              }

              html, body {
                width: 100%;
                height: 100%;
                margin: 0;
                padding: 0;
                background: white;
              }

              body {
                background: white !important;
              }

              main {
                width: 100% !important;
                max-width: 100% !important;
                height: 100vh;
                margin: 0 !important;
                padding: 0 !important;
                display: flex;
                align-items: center;
                justify-content: center;
                background: white;
                page-break-after: avoid;
              }

              main > div {
                width: 100%;
                margin: 0;
                padding: 0;
                display: flex;
                justify-content: center;
              }

              .print\\:hidden {
                display: none !important;
              }

              header, nav, footer, .HomeNav, .HomeFooter {
                display: none !important;
              }

              /* Certificate specific print styles */
              div[style*="aspectRatio"] {
                page-break-inside: avoid;
                break-inside: avoid;
              }
            }
          `}</style>
        </div>
      </main>

      <HomeFooter />
    </div>
  );
};
