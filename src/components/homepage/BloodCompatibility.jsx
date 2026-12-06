import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useTheme } from '../../context/ThemeContext';

/* =====================================================================
   HEMATOLOGY DATASET (RBC ONLY)
   ===================================================================== */
const BLOOD_ORDER = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

const DISPLAY_LABEL = {
  'O-': 'O−',
  'O+': 'O+',
  'A-': 'A−',
  'A+': 'A+',
  'B-': 'B−',
  'B+': 'B+',
  'AB-': 'AB−',
  'AB+': 'AB+',
};

// RBC outgoing donation rules (exact clinical specification)
const RBC_DONATES_TO = {
  'O-': ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
  'O+': ['O+', 'A+', 'B+', 'AB+'],
  'A-': ['A-', 'A+', 'AB-', 'AB+'],
  'A+': ['A+', 'AB+'],
  'B-': ['B-', 'B+', 'AB-', 'AB+'],
  'B+': ['B+', 'AB+'],
  'AB-': ['AB-', 'AB+'],
  'AB+': ['AB+'],
};

// Derive incoming recipients map from outgoing map
const RBC_RECEIVES_FROM = (() => {
  const incoming = {};
  BLOOD_ORDER.forEach((recipient) => {
    incoming[recipient] = BLOOD_ORDER.filter((donor) =>
      RBC_DONATES_TO[donor].includes(recipient)
    );
  });
  return incoming;
})();

const BLOOD_PROFILES = {
  'O-': { antigens: { A: false, B: false, RhD: false }, antibodies: ['Anti-A', 'Anti-B'], indiaPct: '1.9%' },
  'O+': { antigens: { A: false, B: false, RhD: true }, antibodies: ['Anti-A', 'Anti-B'], indiaPct: '35.2%' },
  'A-': { antigens: { A: true, B: false, RhD: false }, antibodies: ['Anti-B'], indiaPct: '1.3%' },
  'A+': { antigens: { A: true, B: false, RhD: true }, antibodies: ['Anti-B'], indiaPct: '21.6%' },
  'B-': { antigens: { A: false, B: true, RhD: false }, antibodies: ['Anti-A'], indiaPct: '1.8%' },
  'B+': { antigens: { A: false, B: true, RhD: true }, antibodies: ['Anti-A'], indiaPct: '30.5%' },
  'AB-': { antigens: { A: true, B: true, RhD: false }, antibodies: [], indiaPct: '0.5%' },
  'AB+': { antigens: { A: true, B: true, RhD: true }, antibodies: [], indiaPct: '7.2%' },
};

function evaluateCrossMatch(donor, recipient) {
  const dProf = BLOOD_PROFILES[donor];
  const rProf = BLOOD_PROFILES[recipient];
  const dLbl = DISPLAY_LABEL[donor];
  const rLbl = DISPLAY_LABEL[recipient];

  const aboConflicts = [];
  if (dProf.antigens.A && !rProf.antigens.A) {
    aboConflicts.push('Anti-A antibodies will attack donor A antigens');
  }
  if (dProf.antigens.B && !rProf.antigens.B) {
    aboConflicts.push('Anti-B antibodies will attack donor B antigens');
  }
  const rhConflict = dProf.antigens.RhD && !rProf.antigens.RhD;

  if (aboConflicts.length === 0 && !rhConflict) {
    let reason = `Recipient's plasma carries no antibodies targeting ${dLbl} red cell antigens, allowing safe transfusion.`;
    if (donor === recipient) {
      reason = `Identical ABO and Rh(D) phenotype (${dLbl}) ensures zero antigen–antibody reactivity.`;
    } else if (donor === 'O-') {
      reason = `Donor O− red cells carry no A, B, or Rh(D) surface antigens, preventing immune agglutination in ${rLbl} recipients.`;
    } else if (recipient === 'AB+') {
      reason = `Recipient AB+ plasma lacks Anti-A, Anti-B, and Anti-D antibodies, safely accepting ${dLbl} red cells.`;
    }
    return { compatible: true, reason };
  }

  if (aboConflicts.length > 0 && rhConflict) {
    return {
      compatible: false,
      reason: `Recipient's ${aboConflicts.join(' and ')}; Rh(D)+ blood also poses sensitization risk to an Rh− recipient.`,
    };
  }
  if (aboConflicts.length > 0) {
    return {
      compatible: false,
      reason: `Recipient's ${aboConflicts.join(' and ')}, triggering acute hemolytic agglutination.`,
    };
  }
  return {
    compatible: false,
    reason: `Donor Rh(D)+ red cells introduce foreign D antigens, posing anti-D alloimmunization risk to an Rh− recipient.`,
  };
}

export const BloodCompatibility = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [pinnedDonor, setPinnedDonor] = useState(null);
  const [pinnedRecipient, setPinnedRecipient] = useState(null);
  const [hoverDonor, setHoverDonor] = useState(null);
  const [hoverRecipient, setHoverRecipient] = useState(null);

  const stageRef = useRef(null);
  const svgRef = useRef(null);
  const donorPortRefs = useRef({});
  const recipientPortRefs = useRef({});
  const touchSlideRef = useRef({ active: false, moved: false, startX: 0, startY: 0, role: null, type: null });

  // Dynamic SVG stage coordinates state
  const [portCoords, setPortCoords] = useState({ donors: {}, recipients: {}, width: 0, height: 0 });

  // Resolve current active view state
  const view = useMemo(() => {
    if (pinnedDonor && pinnedRecipient) {
      return { kind: 'pair', donor: pinnedDonor, recipient: pinnedRecipient, isLockedPair: true };
    }
    if (pinnedDonor && hoverRecipient) {
      return { kind: 'pair', donor: pinnedDonor, recipient: hoverRecipient, isLockedPair: false };
    }
    if (pinnedRecipient && hoverDonor) {
      return { kind: 'pair', donor: hoverDonor, recipient: pinnedRecipient, isLockedPair: false };
    }
    if (pinnedDonor) {
      return { kind: 'donor', donor: pinnedDonor, recipient: null, isPinned: true };
    }
    if (pinnedRecipient) {
      return { kind: 'recipient', donor: null, recipient: pinnedRecipient, isPinned: true };
    }
    if (hoverDonor) {
      return { kind: 'donor', donor: hoverDonor, recipient: null, isPinned: false };
    }
    if (hoverRecipient) {
      return { kind: 'recipient', donor: null, recipient: hoverRecipient, isPinned: false };
    }
    return { kind: 'idle', donor: null, recipient: null };
  }, [pinnedDonor, pinnedRecipient, hoverDonor, hoverRecipient]);

  const pairVerdict = useMemo(() => {
    if (view.kind === 'pair') {
      return evaluateCrossMatch(view.donor, view.recipient);
    }
    return null;
  }, [view]);

  // Recalculate anchor port coordinates relative to stage
  const measurePorts = useCallback(() => {
    if (!stageRef.current) return;
    const stageRect = stageRef.current.getBoundingClientRect();
    if (stageRect.width < 10 || stageRect.height < 10) return;

    const dCoords = {};
    const rCoords = {};

    BLOOD_ORDER.forEach((type) => {
      const dEl = donorPortRefs.current[type];
      const rEl = recipientPortRefs.current[type];
      if (dEl) {
        const r = dEl.getBoundingClientRect();
        dCoords[type] = {
          x: r.left + r.width / 2 - stageRect.left,
          y: r.top + r.height / 2 - stageRect.top,
        };
      }
      if (rEl) {
        const r = rEl.getBoundingClientRect();
        rCoords[type] = {
          x: r.left + r.width / 2 - stageRect.left,
          y: r.top + r.height / 2 - stageRect.top,
        };
      }
    });

    setPortCoords({
      donors: dCoords,
      recipients: rCoords,
      width: stageRect.width,
      height: stageRect.height,
    });
  }, []);

  useEffect(() => {
    measurePorts();
    const handleResize = () => measurePorts();
    window.addEventListener('resize', handleResize);

    let ro;
    if (typeof ResizeObserver !== 'undefined' && stageRef.current) {
      ro = new ResizeObserver(() => measurePorts());
      ro.observe(stageRef.current);
    }

    const t = setTimeout(measurePorts, 100);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (ro) ro.disconnect();
      clearTimeout(t);
    };
  }, [measurePorts]);

  const resetPins = () => {
    setPinnedDonor(null);
    setPinnedRecipient(null);
    setHoverDonor(null);
    setHoverRecipient(null);
  };

  const applyTouchHover = useCallback((role, type) => {
    if (role === 'donor') {
      setHoverDonor(type);
      setHoverRecipient(null);
    } else if (role === 'recipient') {
      setHoverRecipient(type);
      setHoverDonor(null);
    }
  }, []);

  const handleRailTouchStart = useCallback((role, type, e) => {
    const touch = e.touches?.[0];
    if (!touch) return;
    touchSlideRef.current = {
      active: true,
      moved: false,
      startX: touch.clientX,
      startY: touch.clientY,
      role,
      type,
    };
    applyTouchHover(role, type);
  }, [applyTouchHover]);

  const handleRailTouchMove = useCallback((e) => {
    const state = touchSlideRef.current;
    if (!state.active) return;
    const touch = e.touches?.[0];
    if (!touch) return;

    const dx = Math.abs(touch.clientX - state.startX);
    const dy = Math.abs(touch.clientY - state.startY);
    if (dx > 8 || dy > 8) {
      state.moved = true;
    }

    const hit = document.elementFromPoint(touch.clientX, touch.clientY)?.closest('[data-compat-role]');
    if (hit) {
      const hitRole = hit.getAttribute('data-compat-role');
      const hitType = hit.getAttribute('data-compat-type');
      if (hitRole && hitType) {
        if (hitType !== state.type || hitRole !== state.role) {
          state.moved = true;
        }
        applyTouchHover(hitRole, hitType);
        return;
      }
    }
    setHoverDonor(null);
    setHoverRecipient(null);
  }, [applyTouchHover]);

  const handleRailTouchEnd = useCallback(() => {
    setHoverDonor(null);
    setHoverRecipient(null);
    // Reset moved flag after the current tick so tap's synthetic click still executes unless user slid across nodes
    setTimeout(() => {
      touchSlideRef.current.active = false;
      touchSlideRef.current.moved = false;
    }, 0);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && (pinnedDonor || pinnedRecipient)) {
        resetPins();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pinnedDonor, pinnedRecipient]);

  // Helper bezier generator
  const cubicPath = (p1, p2) => {
    if (!p1 || !p2) return '';
    const tension = (p2.x - p1.x) * 0.46;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} C ${(p1.x + tension).toFixed(2)} ${p1.y.toFixed(2)}, ${(p2.x - tension).toFixed(2)} ${p2.y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  };

  const donorColor = isDark ? '#FB7185' : '#E11D48';
  const recColor = isDark ? '#38BDF8' : '#2563EB';
  const matchColor = isDark ? '#10B981' : '#059669';
  const conflictColor = isDark ? '#FB7185' : '#DC2626';
  const weaveStroke = isDark ? '#F3F4F6' : '#111318';
  const idleOpacity = isDark ? 0.12 : 0.09;
  const dimOpacity = 0.03;

  // Active sets
  const matchedRecipients = useMemo(() => {
    if (view.kind === 'donor') return new Set(RBC_DONATES_TO[view.donor]);
    return new Set();
  }, [view]);

  const matchedDonors = useMemo(() => {
    if (view.kind === 'recipient') return new Set(RBC_RECEIVES_FROM[view.recipient]);
    return new Set();
  }, [view]);

  // Midpoint for floating badge
  const midPoint = useMemo(() => {
    if (view.kind === 'pair' && portCoords.donors[view.donor] && portCoords.recipients[view.recipient]) {
      const p1 = portCoords.donors[view.donor];
      const p2 = portCoords.recipients[view.recipient];
      return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    }
    return null;
  }, [view, portCoords]);

  return (
    <section
      id="blood-compatibility"
      className="relative py-[clamp(4rem,5vw+2rem,6.5rem)] border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-300"
    >
      <div className="max-w-content-fluid mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-10 sm:mb-12">
          <h2 className="text-[clamp(1.85rem,3.5vw+1rem,2.75rem)] font-bold text-[var(--text-primary)] tracking-tight leading-[1.15]">
            Blood{' '}
            <span className="text-[var(--color-primary)]">Compatibility</span>
          </h2>
        </div>

        {/* Sankey Card Container */}
        <div className="w-full max-w-[1060px] mx-auto rounded-[24px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--card-shadow)] transition-all duration-300 relative">
          
          {/* Reset Pins Pill (Pinned Top-Right) */}
          {(pinnedDonor || pinnedRecipient) && (
            <div className="absolute top-4 right-4 sm:top-5 sm:right-7 z-30">
              <button
                type="button"
                onClick={resetPins}
                className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-semibold bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--color-primary)] transition-all shadow-sm cursor-pointer"
                title="Clear selections (Esc)"
              >
                <span>Reset</span>
                <kbd className="font-mono text-[9px] px-1 py-0.5 rounded bg-[var(--bg-surface-secondary)] text-[var(--text-muted)]">
                  ESC
                </kbd>
              </button>
            </div>
          )}

          {/* Main Stage: Columns + SVG Ribbon Canvas */}
          <div className="px-3 sm:px-7 pt-5 sm:pt-6 pb-6 sm:pb-7">
            {/* Column Telemetry Headers */}
            <div className="mb-3 px-1">
              <div className="sm:hidden text-center mb-2">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] block">
                  {view.kind === 'pair'
                    ? view.isLockedPair
                      ? 'CROSS-MATCH LOCKED · TAP TO RESET'
                      : 'LIVE CROSS-MATCH · RELEASE OR TAP TO LOCK'
                    : pinnedDonor
                    ? `DONOR ${DISPLAY_LABEL[pinnedDonor]} PINNED · SLIDE OR TAP RECIPIENT`
                    : pinnedRecipient
                    ? `RECIPIENT ${DISPLAY_LABEL[pinnedRecipient]} PINNED · SLIDE OR TAP DONOR`
                    : 'SLIDE FINGER OR TAP NODE TO TRACE'}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <div className="w-[100px] sm:w-[190px] md:w-[220px] flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-rose-600 dark:text-rose-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400" />
                    <span className="hidden sm:inline">DONOR · GIVES</span>
                    <span className="sm:hidden">DONOR</span>
                  </span>
                  <span className="hidden sm:inline font-mono text-[10px] tracking-[0.06em] text-[var(--text-muted)]">
                    MATCHES
                  </span>
                </div>

                <div className="hidden sm:block flex-1 text-center px-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)] truncate block">
                    {view.kind === 'pair'
                      ? view.isLockedPair
                        ? 'DIRECT CROSS-MATCH LOCKED · CLICK NODE OR ESC TO RESET'
                        : 'LIVE CROSS-MATCH PREVIEW · CLICK TO LOCK PAIR'
                      : pinnedDonor
                      ? `DONOR ${DISPLAY_LABEL[pinnedDonor]} PINNED · CLICK ANY RECIPIENT TO TEST`
                      : pinnedRecipient
                      ? `RECIPIENT ${DISPLAY_LABEL[pinnedRecipient]} PINNED · CLICK ANY DONOR TO TEST`
                      : 'HOVER TO TRACE · CLICK BOTH SIDES TO CROSS-MATCH'}
                  </span>
                </div>

                <div className="w-[100px] sm:w-[190px] md:w-[220px] flex items-center justify-between">
                  <span className="hidden sm:inline font-mono text-[10px] tracking-[0.06em] text-[var(--text-muted)]">
                    MATCHES
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] font-bold uppercase tracking-[0.14em] text-blue-600 dark:text-sky-400 ml-auto sm:ml-0">
                    <span className="hidden sm:inline">RECIPIENT · RECEIVES</span>
                    <span className="sm:hidden">RECIPIENT</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-sky-400" />
                  </span>
                </div>
              </div>
            </div>

            {/* Pixel-Exact Relative Stage Container */}
            <div ref={stageRef} className="relative flex items-stretch justify-between select-none min-h-[380px]">
              
              {/* Subtle Micro-Grid Backdrop */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-[100px] right-[100px] sm:left-[190px] sm:right-[190px] md:left-[220px] md:right-[220px] rounded-xl opacity-20 bg-[radial-gradient(#888_1px,transparent_1px)] [background-size:16px_16px]"
              />

              {/* Left Column: 8 Donors */}
              <div
                role="group"
                aria-label="Donor Blood Groups"
                onTouchMove={handleRailTouchMove}
                onTouchEnd={handleRailTouchEnd}
                onTouchCancel={handleRailTouchEnd}
                className="relative z-10 w-[100px] sm:w-[190px] md:w-[220px] flex flex-col gap-2 [@media(hover:none)]:touch-none"
              >
                {BLOOD_ORDER.map((type) => {
                  const outList = RBC_DONATES_TO[type];
                  const isUniv = outList.length === 8;
                  const isPinned = pinnedDonor === type;

                  let isDimmed = false;
                  let isActive = false;
                  let isLinked = false;
                  let isPairSafe = false;
                  let isPairBlocked = false;

                  if (view.kind === 'donor') {
                    if (view.donor === type) isActive = true;
                    else isDimmed = true;
                  } else if (view.kind === 'recipient') {
                    if (matchedDonors.has(type)) isLinked = true;
                    else isDimmed = true;
                  } else if (view.kind === 'pair') {
                    if (view.donor === type) {
                      if (pairVerdict?.compatible) isPairSafe = true;
                      else isPairBlocked = true;
                    } else {
                      isDimmed = true;
                    }
                  }

                  return (
                    <button
                      key={type}
                      type="button"
                      data-compat-role="donor"
                      data-compat-type={type}
                      onClick={() => {
                        if (touchSlideRef.current.moved) return;
                        setPinnedDonor((prev) => (prev === type ? null : type));
                      }}
                      onTouchStart={(e) => handleRailTouchStart('donor', type, e)}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'mouse') return;
                        setHoverDonor(type);
                        setHoverRecipient(null);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType !== 'mouse') return;
                        if (hoverDonor === type) setHoverDonor(null);
                      }}
                      className={`group relative w-full min-h-[44px] h-[44px] sm:h-[46px] px-2 sm:px-3 rounded-xl flex items-center justify-between gap-1 cursor-pointer text-left border transition-all duration-200 ${
                        isDimmed ? 'opacity-25' : 'opacity-100'
                      } ${
                        isActive
                          ? 'bg-rose-500/10 dark:bg-rose-500/20 border-rose-500/40 shadow-sm'
                          : isLinked
                          ? 'bg-blue-500/10 dark:bg-blue-500/20 border-blue-500/40'
                          : isPairSafe
                          ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500/40 shadow-sm'
                          : isPairBlocked
                          ? 'bg-red-500/10 dark:bg-red-500/20 border-red-500/40 shadow-sm'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)] hover:border-[var(--border-medium)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        {isPinned && <span className="w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400 shrink-0" />}
                        <span className="font-bold text-[13px] sm:text-[15px] tabular-nums leading-none text-[var(--text-primary)]">
                          {DISPLAY_LABEL[type]}
                        </span>
                        {isUniv && (
                          <span className="hidden sm:inline-flex font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-md leading-none bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                            UNIV
                          </span>
                        )}
                        {isLinked && (
                          <span className="text-[11px] font-bold leading-none text-blue-600 dark:text-sky-400" aria-hidden="true">
                            ✓
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <span className="font-mono text-[10px] sm:text-[11px] tabular-nums text-[var(--text-muted)]">
                          {outList.length}/8
                        </span>
                        <span
                          ref={(el) => (donorPortRefs.current[type] = el)}
                          className={`w-2.5 h-2.5 rounded-full border transition-all duration-200 ${
                            isActive
                              ? 'bg-rose-600 dark:bg-rose-400 border-rose-600 scale-125'
                              : isLinked
                              ? 'bg-blue-600 dark:bg-sky-400 border-blue-600 scale-110'
                              : isPairSafe
                              ? 'bg-emerald-600 dark:bg-emerald-400 border-emerald-600 scale-125'
                              : isPairBlocked
                              ? 'bg-red-600 dark:bg-red-400 border-red-600 scale-125'
                              : 'bg-[var(--bg-surface-secondary)] border-[var(--border-strong)]'
                          }`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Center SVG Ribbon Canvas */}
              <svg
                ref={svgRef}
                className="pointer-events-none absolute inset-0 w-full h-full z-0 overflow-visible"
                viewBox={`0 0 ${portCoords.width || 100} ${portCoords.height || 100}`}
              >
                <defs>
                  <filter id="ll-soft-glow" x="-20%" y="-40%" width="140%" height="180%">
                    <feGaussianBlur stdDeviation="2.5" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                  {view.kind === 'pair' && pairVerdict?.compatible && portCoords.donors[view.donor] && portCoords.recipients[view.recipient] && (
                    <linearGradient
                      id="ll-pair-grad"
                      gradientUnits="userSpaceOnUse"
                      x1={portCoords.donors[view.donor].x}
                      y1={portCoords.donors[view.donor].y}
                      x2={portCoords.recipients[view.recipient].x}
                      y2={portCoords.recipients[view.recipient].y}
                    >
                      <stop offset="0%" stopColor={donorColor} />
                      <stop offset="50%" stopColor={matchColor} />
                      <stop offset="100%" stopColor={recColor} />
                    </linearGradient>
                  )}
                </defs>

                {/* Layer 1: Background idle/dim silk weave */}
                <g>
                  {BLOOD_ORDER.map((donor) =>
                    RBC_DONATES_TO[donor].map((recipient) => {
                      const p1 = portCoords.donors[donor];
                      const p2 = portCoords.recipients[recipient];
                      if (!p1 || !p2) return null;

                      const isHighlighted =
                        (view.kind === 'donor' && view.donor === donor) ||
                        (view.kind === 'recipient' && view.recipient === recipient) ||
                        (view.kind === 'pair' && view.donor === donor && view.recipient === recipient);

                      if (isHighlighted) return null;

                      return (
                        <path
                          key={`${donor}->${recipient}`}
                          d={cubicPath(p1, p2)}
                          fill="none"
                          stroke={weaveStroke}
                          strokeWidth={view.kind === 'idle' ? 1.15 : 1}
                          opacity={view.kind === 'idle' ? idleOpacity : dimOpacity}
                          className="transition-all duration-300"
                        />
                      );
                    })
                  )}
                </g>

                {/* Layer 2: Active spotlights */}
                <g>
                  {view.kind === 'donor' && portCoords.donors[view.donor] && (
                    RBC_DONATES_TO[view.donor].map((recipient) => {
                      const p1 = portCoords.donors[view.donor];
                      const p2 = portCoords.recipients[recipient];
                      if (!p1 || !p2) return null;
                      const d = cubicPath(p1, p2);
                      return (
                        <g key={`spotlight-${recipient}`}>
                          <path d={d} fill="none" stroke={donorColor} strokeWidth="6" opacity={isDark ? 0.16 : 0.12} strokeLinecap="round" />
                          <path d={d} fill="none" stroke={donorColor} strokeWidth="2.15" opacity="0.92" strokeLinecap="round" />
                        </g>
                      );
                    })
                  )}

                  {view.kind === 'recipient' && portCoords.recipients[view.recipient] && (
                    RBC_RECEIVES_FROM[view.recipient].map((donor) => {
                      const p1 = portCoords.donors[donor];
                      const p2 = portCoords.recipients[view.recipient];
                      if (!p1 || !p2) return null;
                      const d = cubicPath(p1, p2);
                      return (
                        <g key={`spotlight-${donor}`}>
                          <path d={d} fill="none" stroke={recColor} strokeWidth="6" opacity={isDark ? 0.16 : 0.12} strokeLinecap="round" />
                          <path d={d} fill="none" stroke={recColor} strokeWidth="2.15" opacity="0.92" strokeLinecap="round" />
                        </g>
                      );
                    })
                  )}

                  {view.kind === 'pair' && pairVerdict && portCoords.donors[view.donor] && portCoords.recipients[view.recipient] && (
                    (() => {
                      const p1 = portCoords.donors[view.donor];
                      const p2 = portCoords.recipients[view.recipient];
                      const d = cubicPath(p1, p2);

                      if (pairVerdict.compatible) {
                        return (
                          <g key="pair-compatible">
                            <path d={d} fill="none" stroke="url(#ll-pair-grad)" strokeWidth="11" opacity={isDark ? 0.24 : 0.16} strokeLinecap="round" filter="url(#ll-soft-glow)" />
                            <path d={d} fill="none" stroke="url(#ll-pair-grad)" strokeWidth="3.25" strokeLinecap="round" />
                          </g>
                        );
                      } else {
                        return (
                          <g key="pair-conflict">
                            <path d={d} fill="none" stroke={conflictColor} strokeWidth="8" opacity={isDark ? 0.18 : 0.12} strokeLinecap="round" />
                            <path d={d} fill="none" stroke={conflictColor} strokeWidth="2.4" strokeDasharray="7 6" strokeLinecap="round" />
                          </g>
                        );
                      }
                    })()
                  )}
                </g>
              </svg>

              {/* Floating Cross-Match Verdict Pill */}
              {view.kind === 'pair' && pairVerdict && midPoint && (
                <div
                  style={{ left: `${midPoint.x}px`, top: `${midPoint.y}px` }}
                  className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-mono text-[10px] sm:text-[11px] font-bold tracking-[0.08em] uppercase whitespace-nowrap shadow-lg ${
                    pairVerdict.compatible
                      ? 'bg-emerald-600 text-white shadow-emerald-600/30 ring-4 ring-white dark:ring-neutral-900'
                      : 'bg-red-600 text-white shadow-red-600/30 ring-4 ring-white dark:ring-neutral-900'
                  }`}
                >
                  <span>{pairVerdict.compatible ? '✓' : '✕'}</span>
                  <span>{pairVerdict.compatible ? 'COMPATIBLE' : 'INCOMPATIBLE'}</span>
                </div>
              )}

              {/* Right Column: 8 Recipients */}
              <div
                role="group"
                aria-label="Recipient Blood Groups"
                onTouchMove={handleRailTouchMove}
                onTouchEnd={handleRailTouchEnd}
                onTouchCancel={handleRailTouchEnd}
                className="relative z-10 w-[100px] sm:w-[190px] md:w-[220px] flex flex-col gap-2 [@media(hover:none)]:touch-none"
              >
                {BLOOD_ORDER.map((type) => {
                  const inList = RBC_RECEIVES_FROM[type];
                  const isUniv = inList.length === 8;
                  const isPinned = pinnedRecipient === type;

                  let isDimmed = false;
                  let isActive = false;
                  let isLinked = false;
                  let isPairSafe = false;
                  let isPairBlocked = false;

                  if (view.kind === 'recipient') {
                    if (view.recipient === type) isActive = true;
                    else isDimmed = true;
                  } else if (view.kind === 'donor') {
                    if (matchedRecipients.has(type)) isLinked = true;
                    else isDimmed = true;
                  } else if (view.kind === 'pair') {
                    if (view.recipient === type) {
                      if (pairVerdict?.compatible) isPairSafe = true;
                      else isPairBlocked = true;
                    } else {
                      isDimmed = true;
                    }
                  }

                  return (
                    <button
                      key={type}
                      type="button"
                      data-compat-role="recipient"
                      data-compat-type={type}
                      onClick={() => {
                        if (touchSlideRef.current.moved) return;
                        setPinnedRecipient((prev) => (prev === type ? null : type));
                      }}
                      onTouchStart={(e) => handleRailTouchStart('recipient', type, e)}
                      onPointerEnter={(e) => {
                        if (e.pointerType !== 'mouse') return;
                        setHoverRecipient(type);
                        setHoverDonor(null);
                      }}
                      onPointerLeave={(e) => {
                        if (e.pointerType !== 'mouse') return;
                        if (hoverRecipient === type) setHoverRecipient(null);
                      }}
                      className={`group relative w-full min-h-[44px] h-[44px] sm:h-[46px] px-2 sm:px-3 rounded-xl flex items-center justify-between gap-1 cursor-pointer text-right border transition-all duration-200 ${
                        isDimmed ? 'opacity-25' : 'opacity-100'
                      } ${
                        isActive
                          ? 'bg-blue-500/10 dark:bg-blue-500/20 border-blue-500/40 shadow-sm'
                          : isLinked
                          ? 'bg-rose-500/10 dark:bg-rose-500/20 border-rose-500/40'
                          : isPairSafe
                          ? 'bg-emerald-500/10 dark:bg-emerald-500/20 border-emerald-500/40 shadow-sm'
                          : isPairBlocked
                          ? 'bg-red-500/10 dark:bg-red-500/20 border-red-500/40 shadow-sm'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)] hover:border-[var(--border-medium)]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                        <span
                          ref={(el) => (recipientPortRefs.current[type] = el)}
                          className={`w-2.5 h-2.5 rounded-full border transition-all duration-200 ${
                            isActive
                              ? 'bg-blue-600 dark:bg-sky-400 border-blue-600 scale-125'
                              : isLinked
                              ? 'bg-rose-600 dark:bg-rose-400 border-rose-600 scale-110'
                              : isPairSafe
                              ? 'bg-emerald-600 dark:bg-emerald-400 border-emerald-600 scale-125'
                              : isPairBlocked
                              ? 'bg-red-600 dark:bg-red-400 border-red-600 scale-125'
                              : 'bg-[var(--bg-surface-secondary)] border-[var(--border-strong)]'
                          }`}
                        />
                        <span className="font-mono text-[10px] sm:text-[11px] tabular-nums text-[var(--text-muted)]">
                          {inList.length}/8
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 justify-end">
                        {isLinked && (
                          <span className="text-[11px] font-bold leading-none text-rose-600 dark:text-rose-400" aria-hidden="true">
                            ✓
                          </span>
                        )}
                        {isUniv && (
                          <span className="hidden sm:inline-flex font-mono text-[8.5px] font-bold uppercase tracking-[0.08em] px-1.5 py-0.5 rounded-md leading-none bg-blue-500/10 text-blue-600 dark:text-sky-400 border border-blue-500/30">
                            UNIV
                          </span>
                        )}
                        <span className="font-bold text-[13px] sm:text-[15px] tabular-nums leading-none text-[var(--text-primary)]">
                          {DISPLAY_LABEL[type]}
                        </span>
                        {isPinned && <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-sky-400 shrink-0" />}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
