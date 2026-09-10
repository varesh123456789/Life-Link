import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { Navbar } from '../components/common/Navbar';
import { Card } from '../components/common/Card';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Select } from '../components/common/Select';
import { Badge } from '../components/common/Badge';
import { Modal } from '../components/common/Modal';
import { Spinner } from '../components/common/Spinner';
import { EmptyState } from '../components/common/EmptyState';
import { Callout } from '../components/common/Callout';
import { IconButton } from '../components/common/IconButton';
import { ThemeToggle } from '../components/common/ThemeToggle';

/**
 * StyleGuide — developer-facing showcase of every design token and component
 * in the system. Mounted at /style-guide. Gated behind auth so it's not a
 * public distraction. Intended for visual verification when extending the
 * design system, NOT for production users.
 */
export const StyleGuide = () => {
  const { user, userProfile, loading: authLoading } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [modalOpen, setModalOpen] = useState(false);
  const [loadingBtn, setLoadingBtn] = useState(false);
  const [demoValue, setDemoValue] = useState('');

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)]">
        <Spinner size="lg" label="Loading style guide" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center px-4">
        <Card title="Style Guide — Restricted" className="max-w-md">
          <p className="text-sm text-[var(--text-secondary)]">
            This page is a developer reference for the design system and is only
            visible to authenticated users.
          </p>
          <div className="mt-4 flex gap-2">
            <Button onClick={() => (window.location.href = '/login')}>Login</Button>
            <Button variant="outline" onClick={() => (window.location.href = '/')}>
              Back to home
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200">
      <Navbar />

      <main className="max-w-content mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <header className="mb-10">
          <div className="flex items-center gap-3 mb-2">
            <Badge variant="danger" size="sm">Internal</Badge>
            <Badge variant="info" size="sm">v1.0</Badge>
            <span className="text-xs text-[var(--text-muted)]">
              Logged in as <span className="font-semibold">{userProfile?.role || 'user'}</span>
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">LifeLink Design System</h1>
          <p className="mt-2 text-sm text-[var(--text-muted)] max-w-2xl">
            A reference of every token, primitive, and component in the system.
            Use this page to verify visual consistency in both light and dark mode.
            Current theme: <span className="font-semibold text-[var(--text-primary)]">{isDark ? 'Dark' : 'Light'}</span>.
          </p>
          <div className="mt-4 flex gap-2">
            <Button onClick={toggleTheme} variant="secondary" size="sm">
              Toggle theme
            </Button>
            <Button onClick={() => (window.location.href = '/')} variant="ghost" size="sm">
              Back to home
            </Button>
          </div>
        </header>

        {/* ── 1. Color tokens ─────────────────────────────────────────────── */}
        <Section title="1. Color tokens" subtitle="Semantic and brand colors. Auto-flip with the active theme.">
          <ColorSwatches />
        </Section>

        {/* ── 2. Type scale ───────────────────────────────────────────────── */}
        <Section title="2. Type scale" subtitle="Fluid type using clamp() — legible at 100% to 150% zoom.">
          <TypeScale />
        </Section>

        {/* ── 3. Buttons ──────────────────────────────────────────────────── */}
        <Section title="3. Buttons" subtitle="Seven variants, three sizes, icon/loading/iconOnly states.">
          <ButtonsSection
            loadingBtn={loadingBtn}
            setLoadingBtn={setLoadingBtn}
          />
        </Section>

        {/* ── 4. Cards ────────────────────────────────────────────────────── */}
        <Section title="4. Cards" subtitle="Flat, raised (default), and floating elevations. Interactive adds a hover-lift.">
          <CardsSection />
        </Section>

        {/* ── 5. Inputs / Selects ─────────────────────────────────────────── */}
        <Section title="5. Inputs & selects" subtitle="Default, focus, success, and error states. With inline icons.">
          <InputsSection
            value={demoValue}
            onChange={(e) => setDemoValue(e.target.value)}
          />
        </Section>

        {/* ── 6. Badges ───────────────────────────────────────────────────── */}
        <Section title="6. Badges" subtitle="All seven variants, four sizes, with an optional leading dot.">
          <BadgesSection />
        </Section>

        {/* ── 7. Modals ───────────────────────────────────────────────────── */}
        <Section title="7. Modals" subtitle="Accessible dialog with focus trap, Escape, and backdrop close. Body scroll is locked while open.">
          <Button onClick={() => setModalOpen(true)}>Open modal</Button>
          <Modal
            isOpen={modalOpen}
            onClose={() => setModalOpen(false)}
            title="Donor eligibility notice"
            description="Read before continuing to register."
            size="md"
            footer={
              <>
                <Button variant="ghost" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => setModalOpen(false)}>I understand</Button>
              </>
            }
          >
            <p className="leading-relaxed">
              By registering as a donor you confirm that you are between 18 and
              65 years of age, weigh at least 50kg, and are in general good
              health. The final eligibility decision rests with the accredited
              blood center at the time of donation.
            </p>
            <Callout
              variant="warning"
              title="One important note"
              description="If you've taken antibiotics in the last 14 days, please wait until the course is complete before donating."
              className="mt-4"
            />
          </Modal>
        </Section>

        {/* ── 8. Spinners / EmptyState / Callouts / IconButtons ───────────── */}
        <Section title="8. Spinners" subtitle="Three sizes, brand-tinted ring, screen-reader-only label.">
          <div className="flex flex-wrap items-center gap-6">
            <div className="flex flex-col items-center gap-2">
              <Spinner size="sm" />
              <span className="text-xs text-[var(--text-muted)]">sm</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Spinner size="md" />
              <span className="text-xs text-[var(--text-muted)]">md</span>
            </div>
            <div className="flex flex-col items-center gap-2">
              <Spinner size="lg" />
              <span className="text-xs text-[var(--text-muted)]">lg</span>
            </div>
          </div>
        </Section>

        <Section title="9. EmptyState" subtitle="Used wherever a list returns no rows.">
          <EmptyState
            icon={
              <svg viewBox="0 0 24 24" className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            }
            title="No donation requests yet"
            description="When someone in your area needs a match, you'll see active requests here."
            action={<Button size="sm">Browse requests</Button>}
          />
        </Section>

        <Section title="10. Callouts" subtitle="Four semantic variants. Role is 'alert' for warning/danger.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Callout
              variant="info"
              title="Heads up"
              description="Your last donation was less than 90 days ago — you may not be eligible yet."
            />
            <Callout
              variant="success"
              title="Profile complete"
              description="All required fields are filled. You're ready to respond to requests."
            />
            <Callout
              variant="warning"
              title="Action needed"
              description="Please verify your email address to unlock the requester dashboard."
              action={<Button size="sm" variant="subtle">Resend email</Button>}
            />
            <Callout
              variant="danger"
              title="Request expired"
              description="This urgent request timed out 2 hours ago. A new search has been started."
            />
          </div>
        </Section>

        <Section title="11. IconButtons" subtitle="Square icon-only triggers. Always require ariaLabel.">
          <div className="flex flex-wrap items-center gap-3">
            <IconButton ariaLabel="Settings" variant="ghost">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
            </IconButton>
            <IconButton ariaLabel="Notifications" variant="solid">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </IconButton>
            <IconButton ariaLabel="Heart" variant="brand">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </IconButton>
            <IconButton ariaLabel="Filter" variant="subtle">
              <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
              </svg>
            </IconButton>
            <ThemeToggle />
          </div>
        </Section>

        {/* ── 12. Status utility classes ────────────────────────────────── */}
        <Section title="12. Status utility classes" subtitle="app-status-* — auto-themed for both light and dark. Use everywhere instead of inline colored alerts.">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="app-status-success px-4 py-3 rounded-md border text-sm font-medium">
              ✓ Donation accepted — the requester has been notified.
            </div>
            <div className="app-status-warning px-4 py-3 rounded-md border text-sm font-medium">
              ⚠ Last donation was 62 days ago — you're eligible to donate again.
            </div>
            <div className="app-status-danger px-4 py-3 rounded-md border text-sm font-medium">
              ✕ Request expired — start a new search.
            </div>
            <div className="app-status-purple px-4 py-3 rounded-md border text-sm font-medium md:col-span-2">
              ✦ Private blood bank — appointment-only donations.
            </div>
          </div>
        </Section>

        {/* ── 13. Radii & shadow scales ─────────────────────────────────── */}
        <Section title="13. Radii & shadow scale" subtitle="Four radius sizes (4 / 8 / 12 / 16px). Three shadow sizes — no colored shadows.">
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                Radii
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 rounded-sm">
                  <div className="text-xs font-mono text-[var(--text-muted)]">rounded-sm</div>
                  <div className="mt-1 text-sm font-semibold">4px</div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 rounded-md">
                  <div className="text-xs font-mono text-[var(--text-muted)]">rounded-md</div>
                  <div className="mt-1 text-sm font-semibold">8px</div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 rounded-lg">
                  <div className="text-xs font-mono text-[var(--text-muted)]">rounded-lg</div>
                  <div className="mt-1 text-sm font-semibold">12px</div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-4 rounded-2xl">
                  <div className="text-xs font-mono text-[var(--text-muted)]">rounded-2xl</div>
                  <div className="mt-1 text-sm font-semibold">16px</div>
                </div>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">
                Shadows
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-xs">
                  <div className="text-xs font-mono text-[var(--text-muted)]">shadow-xs</div>
                  <div className="mt-1 text-sm font-semibold">Buttons, toggles</div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-sm">
                  <div className="text-xs font-mono text-[var(--text-muted)]">shadow-sm</div>
                  <div className="mt-1 text-sm font-semibold">Cards, panels</div>
                </div>
                <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 shadow-md">
                  <div className="text-xs font-mono text-[var(--text-muted)]">shadow-md</div>
                  <div className="mt-1 text-sm font-semibold">Modals, popovers</div>
                </div>
              </div>
            </div>
          </div>
        </Section>

        <footer className="mt-16 pt-8 border-t border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
          <Link to="/" className="hover:text-[var(--text-primary)] transition-colors">
            ← Back to LifeLink home
          </Link>
        </footer>
      </main>
    </div>
  );
};

// ── Section + subcomponents ───────────────────────────────────────────────

const Section = ({ title, subtitle, children }) => (
  <section className="mb-10">
    <div className="mb-4">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
    </div>
    <div className="app-surface rounded-2xl p-5 sm:p-6">{children}</div>
  </section>
);

const ColorSwatches = () => {
  const groups = [
    {
      title: 'Brand',
      swatches: [
        { name: 'primary', cls: 'bg-[var(--color-primary)]' },
        { name: 'primary-hover', cls: 'bg-[var(--color-primary-hover)]' },
        { name: 'primary-light', cls: 'bg-[var(--color-primary-light)]' },
        { name: 'primary-text', cls: 'bg-[var(--color-primary-text)]' },
      ],
    },
    {
      title: 'Surface',
      swatches: [
        { name: 'canvas', cls: 'bg-[var(--bg-canvas)] border border-[var(--border-subtle)]' },
        { name: 'surface', cls: 'bg-[var(--bg-surface)] border border-[var(--border-subtle)]' },
        { name: 'secondary', cls: 'bg-[var(--bg-surface-secondary)]' },
        { name: 'tertiary', cls: 'bg-[var(--bg-surface-tertiary)]' },
        { name: 'elevated', cls: 'bg-[var(--bg-surface-elevated)] border border-[var(--border-subtle)]' },
        { name: 'sunken', cls: 'bg-[var(--bg-surface-sunken)] border border-[var(--border-subtle)]' },
      ],
    },
    {
      title: 'Status',
      swatches: [
        { name: 'success', cls: 'bg-[var(--color-success)]' },
        { name: 'success-bg', cls: 'bg-[var(--color-success-bg)] border border-[var(--color-success-border)]' },
        { name: 'warning', cls: 'bg-[var(--color-warning)]' },
        { name: 'warning-bg', cls: 'bg-[var(--color-warning-bg)] border border-[var(--color-warning-border)]' },
        { name: 'danger', cls: 'bg-[var(--color-danger)]' },
        { name: 'danger-bg', cls: 'bg-[var(--color-danger-bg)] border border-[var(--color-danger-border)]' },
        { name: 'info', cls: 'bg-[var(--color-info)]' },
        { name: 'info-bg', cls: 'bg-[var(--color-info-bg)] border border-[var(--color-info-border)]' },
        { name: 'purple', cls: 'bg-[var(--color-purple)]' },
        { name: 'purple-bg', cls: 'bg-[var(--color-purple-bg)] border border-[var(--color-purple-border)]' },
      ],
    },
    {
      title: 'Border',
      swatches: [
        { name: 'subtle', cls: 'bg-[var(--border-subtle)]' },
        { name: 'medium', cls: 'bg-[var(--border-medium)]' },
        { name: 'strong', cls: 'bg-[var(--border-strong)]' },
      ],
    },
    {
      title: 'Map',
      swatches: [
        { name: 'canvas', cls: 'bg-[var(--map-canvas-bg)] border border-[var(--border-subtle)]' },
        { name: 'state-base', cls: 'bg-[var(--map-state-base)] border border-[var(--map-state-stroke)]' },
        { name: 'state-med', cls: 'bg-[var(--map-state-med)] border border-[var(--map-state-stroke)]' },
        { name: 'state-high', cls: 'bg-[var(--map-state-high)] border border-[var(--map-state-stroke)]' },
        { name: 'state-hover', cls: 'bg-[var(--map-state-hover)] border border-[var(--color-primary)]' },
        { name: 'state-selected', cls: 'bg-[var(--map-state-selected)] border border-[var(--map-state-selected-stroke)]' },
        { name: 'pin-gov', cls: 'bg-[var(--map-pin-gov)]' },
        { name: 'pin-charity', cls: 'bg-[var(--map-pin-charity)]' },
        { name: 'pin-private', cls: 'bg-[var(--map-pin-private)]' },
        { name: 'pin-general', cls: 'bg-[var(--map-pin-general)]' },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      {groups.map((g) => (
        <div key={g.title}>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-2">
            {g.title}
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
            {g.swatches.map((s) => (
              <div key={s.name} className="flex flex-col">
                <div className={`h-12 rounded-lg ${s.cls}`} />
                <span className="mt-1.5 text-[10px] text-[var(--text-muted)] font-mono">{s.name}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

const TypeScale = () => {
  const steps = [
    { label: 'display', cls: 'text-[clamp(2.25rem,4vw+1rem,3.5rem)] font-extrabold tracking-tight', text: 'LifeLink' },
    { label: 'h1',      cls: 'text-3xl sm:text-4xl font-extrabold tracking-tight',                    text: 'Donate blood, save lives' },
    { label: 'h2',      cls: 'text-2xl sm:text-3xl font-bold tracking-tight',                          text: 'Find a blood bank near you' },
    { label: 'h3',      cls: 'text-xl sm:text-2xl font-bold tracking-tight',                           text: 'Recent activity' },
    { label: 'body',    cls: 'text-sm sm:text-base leading-relaxed',                                   text: 'Body copy sits here. Comfortable line height for paragraphs of any length, set in Inter for optimal screen legibility.' },
    { label: 'small',   cls: 'text-xs text-[var(--text-muted)]',                                        text: 'Helper / meta text — used for timestamps, hints, and labels.' },
  ];
  return (
    <div className="space-y-4">
      {steps.map((s) => (
        <div key={s.label} className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-6 pb-3 border-b border-[var(--border-subtle)] last:border-0">
          <span className="w-20 text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] shrink-0">
            {s.label}
          </span>
          <div className={`flex-1 text-[var(--text-primary)] ${s.cls}`}>{s.text}</div>
        </div>
      ))}
    </div>
  );
};

const ButtonsSection = ({ loadingBtn, setLoadingBtn }) => {
  const startDemo = () => {
    setLoadingBtn(true);
    setTimeout(() => setLoadingBtn(false), 1500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <Button>Primary</Button>
        <Button variant="secondary">Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="danger">Danger</Button>
        <Button variant="success">Success</Button>
        <Button variant="subtle">Subtle</Button>
        <Button disabled>Disabled</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm">Small</Button>
        <Button size="md">Medium</Button>
        <Button size="lg">Large</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          icon={
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          }
        >
          With icon
        </Button>
        <Button
          iconRight={
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          }
          variant="secondary"
        >
          With right icon
        </Button>
        <Button loading={loadingBtn} onClick={startDemo}>
          {loadingBtn ? 'Saving…' : 'Click to load'}
        </Button>
        <Button
          iconOnly
          ariaLabel="Add item"
          icon={
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          }
        />
      </div>
    </div>
  );
};

const CardsSection = () => (
  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
    <Card title="Flat" subtitle="Use for dense data on a busy background" elevation="flat">
      <p className="text-sm text-[var(--text-secondary)]">
        No shadow — relies on the border and surface color to lift off the canvas.
      </p>
    </Card>
    <Card title="Raised (default)" subtitle="Most common. Card-default shadow + hover-lift.">
      <p className="text-sm text-[var(--text-secondary)]">
        The default elevation. A soft shadow gives just enough lift without
        feeling heavy.
      </p>
    </Card>
    <Card title="Floating" subtitle="Reserved for popovers and modals" elevation="floating">
      <p className="text-sm text-[var(--text-secondary)]">
        Stronger shadow — usually paired with elevated background.
      </p>
    </Card>
    <Card interactive title="Interactive" subtitle="Click anywhere on this card" className="md:col-span-1">
      <p className="text-sm text-[var(--text-secondary)]">
        Adds a hover-lift and a focus-within ring so the card is keyboard-focusable
        when it contains a link or button.
      </p>
    </Card>
    <div className="md:col-span-2">
      <Card padding="none">
        <Card.Body padding="md">
          <p className="text-sm text-[var(--text-secondary)]">
            Compound API: <code>&lt;Card&gt;&lt;Card.Body&gt;…&lt;/Card.Body&gt;&lt;/Card&gt;</code>{' '}
            — useful when you need explicit control of regions.
          </p>
        </Card.Body>
        <Card.Footer>
          <span className="text-xs text-[var(--text-muted)]">Footer area — uses sunken surface.</span>
        </Card.Footer>
      </Card>
    </div>
  </div>
);

const InputsSection = ({ value, onChange }) => {
  const [input, setInput] = useState('');
  const [success, setSuccess] = useState(true);
  const [error, setError] = useState({ message: 'Phone number is required' });
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <Input label="Default" placeholder="Type something…" value={input} onChange={(e) => setInput(e.target.value)} />
      <Input
        label="With icon"
        placeholder="Search blood banks…"
        iconLeft={
          <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        }
      />
      <Input label="Success" value="A+ Verified" success readOnly />
      <Input label="Error" value="" onChange={() => {}} error={error} />
      <Input label="Small" size="sm" placeholder="Compact input" value={value} onChange={onChange} />
      <Input label="Large" size="lg" placeholder="Generous input" />
      <Input label="Password" type="password" placeholder="Enter password" defaultValue="hunter2hunter2" />
      <Select
        label="Blood group"
        placeholder="Choose…"
        options={['A+', 'A-', 'B+', 'B-', 'O+', 'O-', 'AB+', 'AB-']}
        error={null}
        success={success}
      />
    </div>
  );
};

const BadgesSection = () => (
  <div className="space-y-4">
    <div className="flex flex-wrap items-center gap-2">
      <Badge>Default</Badge>
      <Badge variant="subtle">Subtle</Badge>
      <Badge variant="success">Success</Badge>
      <Badge variant="warning">Warning</Badge>
      <Badge variant="danger">Danger</Badge>
      <Badge variant="info">Info</Badge>
      <Badge variant="purple">Purple</Badge>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Badge size="xs">xs</Badge>
      <Badge size="sm">sm</Badge>
      <Badge size="md">md</Badge>
      <Badge size="lg">lg</Badge>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Badge dot>With dot</Badge>
      <Badge dot variant="success">Active</Badge>
      <Badge dot variant="warning">Pending</Badge>
      <Badge dot variant="danger">Failed</Badge>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Badge bloodGroup="A+">A+</Badge>
      <Badge bloodGroup="O-" size="md">O-</Badge>
      <Badge bloodGroup="AB+" size="lg">AB+</Badge>
    </div>
  </div>
);
