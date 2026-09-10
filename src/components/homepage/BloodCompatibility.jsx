import { useState } from 'react';

// All 8 blood groups, displayed in a stable order.
const BLOOD_GROUPS = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

// Compatibility data: for each blood group, which groups it can donate to
// and which groups it can receive from. Educational reference only.
const COMPATIBILITY = {
  'O-': { donate: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'], receive: ['O-'] },
  'O+': { donate: ['O+', 'A+', 'B+', 'AB+'], receive: ['O-', 'O+'] },
  'A-': { donate: ['A-', 'A+', 'AB-', 'AB+'], receive: ['O-', 'A-'] },
  'A+': { donate: ['A+', 'AB+'], receive: ['O-', 'O+', 'A-', 'A+'] },
  'B-': { donate: ['B-', 'B+', 'AB-', 'AB+'], receive: ['O-', 'B-'] },
  'B+': { donate: ['B+', 'AB+'], receive: ['O-', 'O+', 'B-', 'B+'] },
  'AB-': { donate: ['AB-', 'AB+'], receive: ['O-', 'A-', 'B-', 'AB-'] },
  'AB+': { donate: ['AB+'], receive: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'] },
};

// Inline blood-drop icon, matches the brand mark in HomeNav/HomeFooter.
const DropIcon = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    className={className}
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path
      d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z"
      fill="currentColor"
      fillOpacity="0.2"
    />
    <path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z" />
  </svg>
);

// One compatible-blood-group pill. Emphasises the pill if it equals the
// currently selected group (so users can see their own group in the result).
const BloodPill = ({ group, isSelected }) => (
  <li>
    <span
      className={`inline-flex items-center justify-center min-w-[3.25rem] px-3.5 py-2 rounded-full text-sm sm:text-base font-bold border transition-colors duration-200 ${
        isSelected
          ? 'bg-[var(--color-primary)] border-transparent text-[var(--text-inverse)]'
          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)]'
      }`}
    >
      {group}
    </span>
  </li>
);

// Card showing either "Can Donate To" or "Can Receive From" with a list of
// compatible blood-group pills.
const CompatibilityCard = ({ title, subtitle, groups, selectedGroup, accentClass }) => (
  <div className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-7 lg:p-8 shadow-[var(--card-shadow)]">
    <div aria-hidden="true" className={`pointer-events-none absolute inset-0 ${accentClass}`} />
    <div className="relative">
      <div className="flex items-center gap-2.5 mb-2">
        <span className="text-[var(--color-primary)]">
          <DropIcon className="w-5 h-5" />
        </span>
        <h3 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
          {title}
        </h3>
      </div>
      <p className="text-xs sm:text-sm text-[var(--text-muted)] mb-5">
        {subtitle}
      </p>
      <ul className="flex flex-wrap gap-2 sm:gap-2.5">
        {groups.map((g) => (
          <BloodPill key={g} group={g} isSelected={g === selectedGroup} />
        ))}
      </ul>
    </div>
  </div>
);

export const BloodCompatibility = () => {
  // Default to O- (universal donor) — gives the most visually informative
  // first impression: 8 "donate to" pills, 1 "receive from" pill.
  const [selected, setSelected] = useState('O-');

  const donate = COMPATIBILITY[selected].donate;
  const receive = COMPATIBILITY[selected].receive;

  return (
    <section
      id="blood-compatibility"
      className="relative bg-[var(--bg-surface)] py-[clamp(4rem,5vw+2rem,7rem)] border-t border-[var(--border-subtle)] overflow-hidden"
    >
      <div className="max-w-content-fluid mx-auto">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12 lg:mb-14">
          <span className="inline-block text-[10px] sm:text-xs font-bold tracking-[0.2em] uppercase text-[var(--color-primary)] mb-4 px-3 py-1 rounded-full border border-[var(--color-primary)]/20 bg-[var(--color-primary-light)]">
            Educational Reference
          </span>
          <h2 className="text-[clamp(1.85rem,4vw+1rem,3.25rem)] font-extrabold text-[var(--text-primary)] leading-[1.1] mb-4">
            Blood Group{' '}
            <span className="text-[var(--color-primary)]">
              Compatibility
            </span>
          </h2>
          <p className="text-[clamp(0.95rem,0.4vw+0.85rem,1.1rem)] text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
            Understand which blood groups can donate to and receive from each
            other. Select a blood group to view its compatibility.
          </p>
        </div>

        {/* Blood-group selector chips */}
        <div
          role="radiogroup"
          aria-label="Select a blood group"
          className="flex flex-wrap justify-center gap-2.5 sm:gap-3 mb-10 lg:mb-14"
        >
          {BLOOD_GROUPS.map((g) => {
            const isActive = selected === g;
            return (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => setSelected(g)}
                className={`min-w-[3.5rem] sm:min-w-[4rem] px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-sm sm:text-base font-bold border transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-offset-[var(--bg-surface)] focus:ring-[var(--color-primary)] cursor-pointer ${
                  isActive
                    ? 'bg-[var(--color-primary)] border-transparent text-[var(--text-inverse)]'
                    : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-medium)] hover:text-[var(--text-primary)]'
                }`}
              >
                {g}
              </button>
            );
          })}
        </div>

        {/* Result cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 lg:gap-6 max-w-5xl mx-auto">
          <CompatibilityCard
            title="Can Donate To"
            subtitle={`Blood groups that can receive ${selected} blood.`}
            groups={donate}
            selectedGroup={selected}
            accentClass="bg-[var(--color-primary-light)] opacity-50"
          />
          <CompatibilityCard
            title="Can Receive From"
            subtitle={`Blood groups compatible for ${selected} recipients.`}
            groups={receive}
            selectedGroup={selected}
            accentClass="bg-[var(--color-info-bg)] opacity-50"
          />
        </div>

        {/* Medical disclaimer */}
        <p className="mt-10 lg:mt-12 text-center text-[clamp(0.75rem,0.2vw+0.7rem,0.85rem)] text-[var(--text-muted)] max-w-3xl mx-auto leading-relaxed">
          Blood compatibility information is provided for general educational
          reference. Actual transfusion decisions must always be made by
          qualified healthcare professionals.
        </p>
      </div>
    </section>
  );
};
