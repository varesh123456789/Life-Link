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
      const totalRecords = data?.metadata?.totalRecords || 6552;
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
    directory: 'Verified blood banks across India — 6,500+ facilities in 28 States + 8 Union Territories (36 total).',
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
    <section id="services" className="relative py-14 lg:py-24" aria-label="Services">
      <div className="max-w-[80rem] mx-auto px-6 sm:px-8 lg:px-12">

        <header className="mb-12 lg:mb-16">
          <div className="flex flex-col md:flex-row md:items-baseline md:justify-between gap-6">
            <h2 className="text-[clamp(2.25rem,4vw,3.25rem)] font-semibold text-[var(--text-primary)] tracking-tight leading-[1.05]" style={{ fontFamily: 'var(--font-display)' }}>
              Everything you need. <span className="text-[var(--text-muted)]">Connected.</span>
            </h2>
            <p className="text-base sm:text-lg text-[var(--text-secondary)] font-light max-w-xl">
              One unified network coordinating voluntary donors, patients in urgent need, verified centers, and camps.
            </p>
          </div>
        </header>

        <div className="flex flex-col lg:flex-row gap-8 lg:gap-20 items-start">
          <div className="w-full lg:w-[320px] shrink-0">
            <p className="flex lg:hidden items-center justify-between text-xs font-medium text-[var(--text-muted)] mb-2 px-1">
              <span>All services</span>
              <span className="inline-flex items-center gap-1 text-[var(--color-primary)]">
                <span>Swipe right for Request, Donate, Camps &amp; Register</span>
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12h14m-7-7 7 7-7 7" />
                </svg>
              </span>
            </p>
            <nav
              role="tablist"
              aria-label="Service systems"
              className="flex lg:flex-col gap-2 w-full overflow-x-auto lg:overflow-visible snap-x snap-mandatory lg:snap-none pb-3 lg:pb-0 scrollbar-hide"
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
                    className={`group flex items-center justify-between text-left w-auto min-w-[205px] lg:w-full p-4 rounded-xl border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 shrink-0 snap-start cursor-pointer ${
                      isActive
                        ? 'bg-[var(--bg-surface)] border-[var(--border-subtle)]'
                        : 'border-transparent bg-transparent hover:bg-[var(--bg-surface-secondary)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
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
          </div>

          <div
            role="tabpanel"
            id={`panel-${activeTab}`}
            aria-labelledby={`tab-${activeTab}`}
            key={activeTab}
            className="flex-1 min-w-0 w-full lg:pt-2"
            style={{ transition: reducedMotion ? 'opacity 100ms ease' : 'opacity 200ms ease', opacity: 1 }}
          >
            <div className="mb-8 pb-6 border-b border-[var(--border-subtle)]">
              <h3 className="text-2xl sm:text-3xl font-semibold text-[var(--text-primary)] tracking-tight leading-tight mb-3" style={{ fontFamily: 'var(--font-display)' }}>
                {activeTabObj?.label} <span className="text-[var(--text-muted)] font-normal text-xl sm:text-2xl ml-2">{activeTabObj?.sub}</span>
              </h3>
              <p className="text-base sm:text-lg text-[var(--text-secondary)] leading-relaxed max-w-2xl">
                {description}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-10 items-start">
              <div className="space-y-8">
                <div>
                  <h4 className="text-sm font-medium text-[var(--text-primary)] mb-4">
                    System capabilities
                  </h4>
                  <ul className="space-y-3.5" role="list">
                    {capabilities.map((cap, idx) => (
                      <li key={idx} className="flex items-start gap-3 text-sm sm:text-base text-[var(--text-secondary)]">
                        <svg
                          className="w-4 h-4 text-[var(--color-primary)] shrink-0 mt-1"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M20 6 9 17l-5-5" />
                        </svg>
                        <span className="leading-snug">{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {cta && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={cta.onClick}
                      className="inline-flex items-center gap-2.5 px-6 py-3 rounded-lg text-sm font-medium bg-[var(--color-primary)] text-[var(--text-inverse)] hover:bg-[var(--color-primary-hover)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-2 cursor-pointer"
                    >
                      <span>{cta.text}</span>
                      <svg
                        viewBox="0 0 24 24"
                        fill="none"
                        className="w-4 h-4"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M5 12h14m-7-7 7 7-7 7" />
                      </svg>
                    </button>
                  </div>
                )}
              </div>

              {activeTab === 'directory' && directoryStats && (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl divide-y divide-[var(--border-subtle)]">
                  <div className="p-5 flex items-baseline justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">Verified facilities</div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">Blood banks and centers</div>
                    </div>
                    <div className="font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
                      {directoryStats.totalRecords.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-5 flex items-baseline justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">States and UTs</div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">Nationwide coverage</div>
                    </div>
                    <div className="font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
                      36
                    </div>
                  </div>
                  <div className="p-5 flex items-baseline justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-[var(--text-primary)]">Mapped cities</div>
                      <div className="text-xs text-[var(--text-muted)] mt-0.5">Active local networks</div>
                    </div>
                    <div className="font-mono text-2xl font-semibold text-[var(--text-primary)] tabular-nums">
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
