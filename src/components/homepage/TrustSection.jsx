export const TrustSection = () => {
  const trustPillars = [
    {
      id: 'verified',
      title: 'Accredited Blood Center Data',
      subtitle: 'Official Directory Records',
      description: 'Directory records include official licensing status, nodal officer listings, service timings, and component preparation capability markers.',
      iconColor: 'text-[var(--color-success)]',
      icon: (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      ),
    },
    {
      id: 'rls',
      title: 'Protected Access & RLS',
      subtitle: 'Postgres Row-Level Security',
      description: 'Personal contact records and donation profiles are guarded by database-level Row Level Security policies, ensuring only authorized match participants access relevant data.',
      iconColor: 'text-[var(--color-primary)]',
      icon: (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
    },
    {
      id: 'privacy',
      title: 'Reliable, Private Coordination',
      subtitle: 'Zero Public Scraping',
      description: 'Donor availability, personal phone numbers, and location details are never exposed to public scraping or search. Only direct matches share necessary coordinates.',
      iconColor: 'text-[var(--color-warning)]',
      icon: (
        <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
    },
  ];

  return (
    <section id="trust" className="py-[clamp(4rem,5vw+2rem,7rem)] bg-[var(--bg-surface)] border-t border-[var(--border-subtle)]">
      <div className="max-w-content-fluid mx-auto">

        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-3">
            <span>Privacy & Security</span>
          </div>
          <h2 className="text-[clamp(1.75rem,2.5vw+0.75rem,3.25rem)] font-extrabold text-[var(--text-primary)] tracking-tight mb-4">
            Because blood is personal.
          </h2>
          <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
            Safety, verification, and privacy are engineered into every layer of our database architecture and clinical workflows.
          </p>
        </div>

        {/* 3 Pillars Grid */}
        <div className="grid md:grid-cols-3 gap-6 lg:gap-8">
          {trustPillars.map((pillar) => (
            <div
              key={pillar.id}
              className="bg-[var(--bg-canvas)] rounded-2xl p-7 sm:p-8 border border-[var(--border-subtle)] hover:border-[var(--border-medium)] transition-colors duration-200 flex flex-col justify-between"
            >
              <div>
                <div className={`w-12 h-12 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center mb-5 ${pillar.iconColor}`}>
                  {pillar.icon}
                </div>

                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                  {pillar.subtitle}
                </div>

                <h3 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] mb-2.5">
                  {pillar.title}
                </h3>

                <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                  {pillar.description}
                </p>
              </div>

              <div className="mt-7 pt-4 border-t border-[var(--border-subtle)] flex items-center gap-2 text-xs text-[var(--color-success)]">
                <span>✓</span>
                <span className="font-semibold">Verified Architecture</span>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
};
