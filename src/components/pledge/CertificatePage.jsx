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

  const handleSavePdf = () => {
    const prevTitle = document.title;
    if (certificate?.certificate_number) {
      document.title = `LifeLink-Certificate-${certificate.certificate_number}`;
    }
    window.print();
    document.title = prevTitle;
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

      <main className="flex-1 w-full max-w-full mx-auto px-[var(--layout-gutter)] pt-24 sm:pt-28 pb-10 sm:pb-14 print:p-0 print:m-0">
        <div className="space-y-4 print:space-y-0">
          {/* Certificate Container - Horizontal/Landscape */}
          <div className="flex justify-center print:justify-start print:w-full">
            <div className="w-full max-w-full sm:max-w-4xl print:max-w-none px-2 sm:px-0 space-y-4 print:space-y-0">
              {/* Archival Landscape Certificate */}
              <div
                className="relative bg-[#FAF7F0] text-[#1C1917] rounded-sm border-2 border-[#8B2B2B] print:border-2 print:rounded-none print:m-0 select-none overflow-hidden sm:aspect-[16/10]"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '2rem 2.5rem',
                  maxWidth: '100%',
                  width: '100%',
                }}
              >
                {/* Inner hairline frame */}
                <div className="pointer-events-none absolute inset-2.5 border border-[#8B2B2B]/70" />
                {/* Corner brackets */}
                <div className="pointer-events-none absolute top-2.5 left-2.5 w-3.5 h-3.5 border-r border-b border-[#8B2B2B] rounded-br-full bg-[#FAF7F0]" />
                <div className="pointer-events-none absolute top-2.5 right-2.5 w-3.5 h-3.5 border-l border-b border-[#8B2B2B] rounded-bl-full bg-[#FAF7F0]" />
                <div className="pointer-events-none absolute bottom-2.5 left-2.5 w-3.5 h-3.5 border-r border-t border-[#8B2B2B] rounded-tr-full bg-[#FAF7F0]" />
                <div className="pointer-events-none absolute bottom-2.5 right-2.5 w-3.5 h-3.5 border-l border-t border-[#8B2B2B] rounded-tl-full bg-[#FAF7F0]" />

                {/* Top Section: Left Seal + Center Brand + Right Seal */}
                <div className="relative z-10 flex items-start justify-between gap-4">
                  {/* Left Circular Seal: LIFE • PLEDGE */}
                  <div className="flex-shrink-0">
                    <svg className="w-16 h-16 sm:w-20 sm:h-20" viewBox="0 0 100 100" aria-hidden="true">
                      <defs>
                        <path id="leftSealBottomArc" d="M 12,52 A 38,38 0 0,0 88,52" />
                      </defs>
                      <circle cx="50" cy="50" r="46" fill="#FAF7F0" stroke="#8B2B2B" strokeWidth="1.5" />
                      <circle cx="50" cy="50" r="29" fill="none" stroke="#8B2B2B" strokeWidth="0.9" />
                      <path
                        d="M50 58.5l-1.35-1.2C43.7 52.8 40.5 49.9 40.5 46.4c0-2.8 2.2-5 5-5 1.6 0 3.15.75 4.5 2 1.35-1.25 2.9-2 4.5-2 2.8 0 5 2.2 5 5 0 3.5-3.2 6.4-8.15 10.9L50 58.5z"
                        fill="none"
                        stroke="#8B2B2B"
                        strokeWidth="1.75"
                        strokeLinejoin="round"
                      />
                      <text fill="#8B2B2B" fontSize="7.8" fontWeight="600" letterSpacing="1.6" dominantBaseline="middle">
                        <textPath href="#leftSealBottomArc" startOffset="50%" textAnchor="middle">
                          LIFE • PLEDGE
                        </textPath>
                      </text>
                    </svg>
                  </div>

                  {/* Center Brand Mark */}
                  <div className="flex-1 text-center pt-0.5">
                    <svg className="w-8 h-8 mx-auto mb-1 text-[#8B2B2B]" viewBox="0 0 36 36" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M15 4C15 4 7 13.5 7 20.5a8 8 0 0 0 16 0C23 13.5 15 4 15 4z" />
                      <path d="M22.5 27.5l-1-.9c-3.4-3.1-5.5-5.1-5.5-7.6 0-2 1.5-3.5 3.5-3.5 1.1 0 2.2.55 3 1.4.8-.85 1.9-1.4 3-1.4 2 0 3.5 1.5 3.5 3.5 0 2.5-2.1 4.5-5.5 7.6l-1 .9z" fill="#FAF7F0" />
                    </svg>
                    <div className="text-sm sm:text-base font-bold tracking-[0.26em] text-[#1C1917] uppercase">
                      LIFELINK
                    </div>
                    <div className="text-[11px] font-serif italic text-[#57534E]">
                      Connecting people to blood when it matters
                    </div>
                  </div>

                  {/* Right Circular Seal: OFFICIAL • VERIFIED / LIFELINK */}
                  <div className="flex-shrink-0">
                    <svg className="w-16 h-16 sm:w-20 sm:h-20" viewBox="0 0 100 100" aria-hidden="true">
                      <defs>
                        <path id="rightSealTopArc" d="M 12,50 A 38,38 0 0,1 88,50" />
                        <path id="rightSealBottomArc" d="M 12,52 A 38,38 0 0,0 88,52" />
                      </defs>
                      <circle cx="50" cy="50" r="46" fill="#FAF7F0" stroke="#8B2B2B" strokeWidth="1.5" />
                      <circle cx="50" cy="50" r="29" fill="none" stroke="#8B2B2B" strokeWidth="0.9" />
                      <polyline
                        points="42,50 47.5,55.5 58.5,44"
                        fill="none"
                        stroke="#8B2B2B"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <text fill="#1C1917" fontSize="6.6" fontWeight="600" letterSpacing="1.2" dominantBaseline="middle">
                        <textPath href="#rightSealTopArc" startOffset="50%" textAnchor="middle">
                          OFFICIAL • VERIFIED
                        </textPath>
                      </text>
                      <text fill="#1C1917" fontSize="7.2" fontWeight="600" letterSpacing="1.8" dominantBaseline="middle">
                        <textPath href="#rightSealBottomArc" startOffset="50%" textAnchor="middle">
                          LIFELINK
                        </textPath>
                      </text>
                    </svg>
                  </div>
                </div>

                {/* Title Block */}
                <div className="relative z-10 text-center space-y-1">
                  <div className="flex items-center justify-center gap-3 max-w-md mx-auto">
                    <span className="h-px flex-1 bg-[#D6CEC0]" />
                    <span className="text-[11px] sm:text-xs font-medium tracking-[0.24em] uppercase text-[#8B2B2B]">
                      Blood Donation Pledge
                    </span>
                    <span className="h-px flex-1 bg-[#D6CEC0]" />
                  </div>
                  <h1 className="font-serif text-3xl sm:text-5xl font-bold tracking-[0.08em] text-[#1C1917] uppercase leading-none pt-1">
                    Certificate
                  </h1>
                  <div className="text-xs sm:text-sm font-medium tracking-[0.35em] text-[#1C1917] uppercase">
                    Of Pledge
                  </div>
                </div>

                {/* Middle Section: Recognition Text */}
                <div className="relative z-10 text-center space-y-1.5">
                  <p className="font-serif italic text-xs sm:text-sm text-[#44403C]">
                    This certificate recognizes
                  </p>
                  <p className="font-serif text-2xl sm:text-4xl font-bold text-[#1C1917] tracking-tight">
                    {certificate.full_name}
                  </p>
                  <p className="text-xs sm:text-sm text-[#44403C] max-w-xl mx-auto">
                    for making a voluntary commitment to donate blood whenever eligible and able
                  </p>
                </div>

                {/* Metadata Band */}
                <div className="relative z-10 bg-[#F2ECE0] border-y border-[#8B2B2B]/80 py-3 px-4 sm:px-6">
                  <div className="pointer-events-none absolute inset-x-0 top-1 h-px bg-[#8B2B2B]/35" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-1 h-px bg-[#8B2B2B]/35" />

                  <div className="grid grid-cols-3 items-center divide-x divide-[#D6CEC0] text-center sm:pr-28">
                    <div className="px-2">
                      <p className="text-[10px] font-medium tracking-[0.14em] uppercase text-[#57534E] mb-0.5">
                        Certificate No.
                      </p>
                      <p className="text-xs sm:text-sm font-mono font-semibold tabular-nums text-[#1C1917] truncate">
                        {certificate.certificate_number}
                      </p>
                    </div>

                    <div className="px-2">
                      <p className="text-[10px] font-medium tracking-[0.14em] uppercase text-[#57534E] mb-0.5">
                        From
                      </p>
                      <p className="font-serif text-xs sm:text-base font-semibold text-[#1C1917] truncate">
                        {certificate.city || 'India'}
                      </p>
                    </div>

                    <div className="px-2">
                      <p className="text-[10px] font-medium tracking-[0.14em] uppercase text-[#57534E] mb-0.5">
                        Pledged On
                      </p>
                      <p className="font-serif text-xs sm:text-base font-semibold tabular-nums text-[#1C1917] truncate">
                        {formattedDate}
                      </p>
                    </div>
                  </div>

                  {/* Overlapping Circular Stamp */}
                  <div className="hidden sm:block absolute -bottom-7 right-4 z-20">
                    <svg className="w-24 h-24" viewBox="0 0 110 110" aria-hidden="true">
                      <defs>
                        <path id="stampTopArc" d="M 14,55 A 41,41 0 0,1 96,55" />
                        <path id="stampBottomArc" d="M 14,57 A 41,41 0 0,0 96,57" />
                      </defs>
                      <circle cx="55" cy="55" r="50" fill="#FAF7F0" stroke="#8B2B2B" strokeWidth="1.5" />
                      <circle cx="55" cy="55" r="31" fill="none" stroke="#8B2B2B" strokeWidth="0.9" />
                      <text fill="#8B2B2B" fontSize="6.4" fontWeight="700" letterSpacing="0.9" dominantBaseline="middle">
                        <textPath href="#stampTopArc" startOffset="50%" textAnchor="middle">
                          LIFELINK BLOOD DONATION PLEDGE
                        </textPath>
                      </text>
                      <text fill="#8B2B2B" fontSize="6.5" fontWeight="700" letterSpacing="1.4" dominantBaseline="middle">
                        <textPath href="#stampBottomArc" startOffset="50%" textAnchor="middle">
                          • {(certificate.city || 'INDIA').toUpperCase()} •
                        </textPath>
                      </text>
                      <g transform="translate(41.5, 40.5) scale(0.75)" stroke="#8B2B2B" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M15 4C15 4 7 13.5 7 20.5a8 8 0 0 0 16 0C23 13.5 15 4 15 4z" />
                        <path d="M22.5 27.5l-1-.9c-3.4-3.1-5.5-5.1-5.5-7.6 0-2 1.5-3.5 3.5-3.5 1.1 0 2.2.55 3 1.4.8-.85 1.9-1.4 3-1.4 2 0 3.5 1.5 3.5 3.5 0 2.5-2.1 4.5-5.5 7.6l-1 .9z" fill="#FAF7F0" />
                      </g>
                    </svg>
                  </div>
                </div>

                {/* Bottom Footer */}
                <div className="relative z-10 text-center space-y-0.5 pt-1">
                  <div className="flex items-center justify-center gap-3 max-w-md mx-auto">
                    <span className="h-px flex-1 bg-[#D6CEC0]" />
                    <span className="text-xs font-semibold text-[#1C1917]">
                      Every blood has a destination
                    </span>
                    <span className="h-px flex-1 bg-[#D6CEC0]" />
                  </div>
                  <p className="text-[11px] font-serif italic text-[#57534E]">
                    LifeLink — Connecting people to blood when it matters
                  </p>
                </div>
              </div>

              {/* Save PDF Button (bottom-right) */}
              <div className="flex justify-end print:hidden">
                <button
                  type="button"
                  onClick={handleSavePdf}
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-medium)] hover:bg-[var(--bg-surface-secondary)] transition-colors cursor-pointer flex items-center gap-2"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                  </svg>
                  <span>Save</span>
                </button>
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
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
              }

              html, body {
                width: 100%;
                height: 100%;
                margin: 0;
                padding: 0;
                background: white !important;
              }

              main {
                width: 100% !important;
                max-width: 100% !important;
                height: 100vh;
                margin: 0 !important;
                padding: 0.5in !important;
                display: flex;
                align-items: center;
                justify-content: center;
                background: white !important;
                page-break-after: avoid;
              }

              main > div {
                width: 100%;
                margin: 0;
                padding: 0;
                display: flex;
                justify-content: center;
              }

              .print\\:hidden,
              header,
              nav,
              footer,
              .HomeNav,
              .HomeFooter,
              .fixed {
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
