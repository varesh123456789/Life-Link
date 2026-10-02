import { useState, useEffect, useMemo, useCallback } from 'react';
import { useHomeNav } from './useHomeNav';

const usePrefersReducedMotion = () => {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const h = (e) => setReduced(e.matches);
    mq.addEventListener('change', h);
    return () => mq.removeEventListener('change', h);
  }, []);
  return reduced;
};

const loadBloodBankData = () =>
  fetch('/data/blood_banks.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);

const tabs = [
  {
    id: 'directory',
    label: 'Directory',
    sub: 'Blood Banks',
    meta: 'Network',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 21h18M5 21V7l8-4v18M19 21V11l-6-4M9 9v.01M9 12v.01M9 15v.01M9 18v.01" />
      </svg>
    ),
  },
  {
    id: 'request',
    label: 'Request',
    sub: 'Blood',
    meta: 'Match',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        <path d="M12 12v4m-2-2h4" />
      </svg>
    ),
  },
  {
    id: 'donate',
    label: 'Donate',
    sub: 'Blood',
    meta: 'Give',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    ),
  },
  {
    id: 'camps',
    label: 'Camps',
    sub: 'Events',
    meta: 'Gather',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
        <line x1="16" y1="2" x2="16" y2="6" />
        <line x1="8" y1="2" x2="8" y2="6" />
        <line x1="3" y1="10" x2="21" y2="10" />
      </svg>
    ),
  },
  {
    id: 'register',
    label: 'Register',
    sub: 'Camp',
    meta: 'Plan',
    icon: (
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
      </svg>
    ),
  },
];

export const ServicesTabs = () => {
  const [activeTab, setActiveTab] = useState('directory');
  const [bloodBankData, setBloodBankData] = useState(null);
  const [directoryStats, setDirectoryStats] = useState(null);
  const reducedMotion = usePrefersReducedMotion();

  const { handleDirectoryClick, handleFindBlood, handleBecomeDonor, handleBloodCamps, handleCreateCamp } = useHomeNav();

  useEffect(() => {
    let mounted = true;
    loadBloodBankData().then((data) => {
      if (!data || !mounted) return;
      setBloodBankData(data);
      const totalRecords = data?.metadata?.totalRecords || 4615;
      const states = Object.keys(data?.stateStats || {});
      const citySet = new Set();
      (data?.bloodBanks || []).forEach((b) => { if (b.city && b.city.trim()) citySet.add(b.city.trim()); });
      setDirectoryStats({ totalRecords, stateCount: states.length, cityCount: citySet.size });
    });
    return () => { mounted = false; };
  }, []);

  const capabilitiesByTab = useMemo(() => ({
    directory: [
      'Search by facility name, city, district, or pincode',
      'Filter by state, category, and component capability',
      'Direct phone contact for real-time availability check',
    ],
    request: [
      'Submit blood request with urgency level',
      'Automatic blood-group compatibility matching',
      'Real-time donor notifications',
    ],
    donate: [
      'Register blood group and city',
      'Toggle donation availability',
      'Receive matched emergency alerts',
    ],
    camps: [
      'Discover blood donation camps',
      'View camp details and availability',
      'Register for donation camps',
    ],
    register: [
      'Create a donation camp',
      'Set date, location, and target units',
      'Manage registrations and attendance',
    ],
  }), []);

  const descriptions = useMemo(() => ({
    directory: 'Verified blood banks across India — 4,615 facilities in 28 States + 8 Union Territories (36 total).',
    request: 'Create urgent blood requests with automated compatibility matching.',
    donate: 'Become a voluntary donor. Your blood is the link.',
    camps: 'Discover and register for community donation drives.',
    register: 'Create public donation camp listings and manage attendance.',
  }), []);

  const ctas = useMemo(() => ({
    directory: { text: 'Explore Directory', onClick: handleDirectoryClick },
    request: { text: 'Request Blood', onClick: handleFindBlood },
    donate: { text: 'Donate Blood', onClick: handleBecomeDonor },
    camps: { text: 'View Camps', onClick: handleBloodCamps },
    register: { text: 'Register Camp', onClick: handleCreateCamp },
  }), [handleDirectoryClick, handleFindBlood, handleBecomeDonor, handleBloodCamps, handleCreateCamp]);

  const handleTabChange = useCallback((tabId) => setActiveTab(tabId), []);

  const handleKeyDown = useCallback((e) => {
    const currentIdx = tabs.findIndex((t) => t.id === activeTab);
    let nextIdx = currentIdx;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); nextIdx = (currentIdx + 1) % tabs.length; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); nextIdx = (currentIdx - 1 + tabs.length) % tabs.length; }
    else if (e.key === 'Home') { e.preventDefault(); nextIdx = 0; }
    else if (e.key === 'End') { e.preventDefault(); nextIdx = tabs.length - 1; }
    else return;
    setActiveTab(tabs[nextIdx].id);
  }, [activeTab]);

  const activeTabObj = tabs.find((t) => t.id === activeTab);
  const cta = ctas[activeTab];
  const capabilities = capabilitiesByTab[activeTab] || [];
  const description = descriptions[activeTab] || '';

  return (
    <section id="services" className="py-14 lg:py-24 bg-[var(--bg-canvas)]" aria-label="Services">
      <div className="max-w-[80rem] mx-auto px-6 sm:px-8 lg:px-12">
        
        <header className="mb-12 lg:mb-16">
          <div className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-6">
            <h2 className="text-[clamp(2.25rem,4vw,3.5rem)] font-extrabold text-[var(--text-primary)] tracking-tight leading-[1]" style={{ fontFamily: 'var(--font-display)' }}>
              Everything you need. <span className="text-[var(--text-muted)]">Connected.</span>
            </h2>
            <p className="text-base sm:text-lg text-[var(--text-secondary)] font-light max-w-xl">
              One unified network coordinating voluntary donors, patients in urgent need, verified centers, and camps.
            </p>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-12 lg:gap-20 items-start">
          <nav
            role="tablist"
            aria-label="Service systems"
            className="flex lg:flex-col gap-2 w-full lg:w-[320px] shrink-0 overflow-x-auto lg:overflow-visible pb-4 lg:pb-0 scrollbar-hide"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  role="tab"
                  aria-selected={isActive}
                  aria-controls={`panel-${tab.id}`}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => handleTabChange(tab.id)}
                  onKeyDown={handleKeyDown}
                  className={`group flex items-center justify-between text-left w-full p-4 rounded-xl transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 shrink-0 ${
                    isActive
                      ? 'bg-[var(--bg-surface)] shadow-sm'
                      : 'bg-transparent hover:bg-[var(--bg-surface-secondary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                  style={{ transition: reducedMotion ? 'none' : 'background-color 200ms ease, transform 150ms ease' }}
                >
                  <div className="flex items-center gap-4">
                    <span className={`flex items-center justify-center w-10 h-10 rounded-lg transition-colors duration-200 ${isActive ? 'bg-[var(--color-primary)] text-[var(--text-inverse)]' : 'bg-[var(--bg-surface-secondary)] text-[var(--text-muted)] group-hover:text-[var(--text-primary)]'}`}>
                      {tab.icon}
                    </span>
                    <div className="flex flex-col">
                      <span className={`text-base font-semibold tracking-tight leading-snug ${isActive ? 'text-[var(--text-primary)]' : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'}`}>
                        {tab.label}
                      </span>
                      <span className="text-sm font-light text-[var(--text-muted)] leading-tight">
                        {tab.sub}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          <div
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            key={activeTab}
            className="flex-1 min-w-0 w-full lg:pt-2"
            style={{ transition: reducedMotion ? 'opacity 100ms ease' : 'opacity 200ms ease', opacity: 1 }}
          >
            <div className="mb-10 pb-6 border-b border-[var(--border-subtle)]">
              <h3 className="text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] tracking-tight leading-tight mb-4" style={{ fontFamily: 'var(--font-display)' }}>
                {activeTabObj?.label} <span className="text-[var(--text-muted)] font-normal text-xl sm:text-2xl ml-2">{activeTabObj?.sub}</span>
              </h3>
              <p className="text-lg text-[var(--text-secondary)] leading-relaxed font-light max-w-2xl">
                {description}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
              <div className="space-y-8">
                <div>
                  <h4 className="text-sm font-semibold tracking-wider text-[var(--text-primary)] mb-5">
                    System Capabilities
                  </h4>
                  <ul className="space-y-4" role="list">
                    {capabilities.map((cap, idx) => (
                      <li key={idx} className="flex items-start gap-4 text-base text-[var(--text-secondary)]">
                        <span className="flex-shrink-0 w-6 h-6 rounded-full bg-[var(--bg-surface-secondary)] text-[var(--color-primary)] flex items-center justify-center text-xs font-bold mt-0.5">
                          ✓
                        </span>
                        <span className="leading-snug">{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {cta && (
                  <div className="pt-4">
                    <button
                      type="button"
                      onClick={cta.onClick}
                      className="group inline-flex items-center gap-3 px-8 py-3.5 rounded-xl text-base font-bold bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 active:scale-[0.98]"
                      style={{ transition: reducedMotion ? 'none' : 'transform 100ms ease, background-color 200ms ease' }}
                    >
                      <span>{cta.text}</span>
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M5 12h14m-7-7l7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>

              {activeTab === 'directory' && directoryStats && (
                <div className="grid grid-cols-2 gap-px bg-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-2xl overflow-hidden">
                  <div className="bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-col justify-center">
                    <div className="font-mono text-4xl sm:text-5xl font-bold text-[var(--text-primary)] tracking-tight tabular-nums mb-2">
                      {directoryStats.totalRecords.toLocaleString()}
                    </div>
                    <div className="text-sm font-medium text-[var(--text-secondary)]">Verified Facilities</div>
                    <div className="text-xs text-[var(--text-muted)] mt-1">Blood banks & centers</div>
                  </div>
                  <div className="bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-col justify-center">
                    <div className="font-mono text-4xl sm:text-5xl font-bold text-[var(--text-primary)] tracking-tight tabular-nums mb-2">
                      36
                    </div>
                    <div className="text-sm font-medium text-[var(--text-secondary)]">States & UTs</div>
                    <div className="text-xs text-[var(--text-muted)] mt-1">Nationwide Coverage</div>
                  </div>
                  <div className="bg-[var(--bg-surface)] p-6 sm:p-8 col-span-2 flex items-center justify-between">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-secondary)]">Mapped Cities</div>
                      <div className="text-xs text-[var(--text-muted)] mt-1">Active local networks</div>
                    </div>
                    <div className="font-mono text-xl sm:text-2xl font-bold text-[var(--text-primary)] tabular-nums">
                      {directoryStats.cityCount.toLocaleString()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
