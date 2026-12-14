import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useTheme } from '../../context/ThemeContext';

/* =====================================================================
   HEMATOLOGY DATASET (PACKED RED BLOOD CELLS — PRBC)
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
  'O-': { antigens: { A: false, B: false, RhD: false } },
  'O+': { antigens: { A: false, B: false, RhD: true } },
  'A-': { antigens: { A: true, B: false, RhD: false } },
  'A+': { antigens: { A: true, B: false, RhD: true } },
  'B-': { antigens: { A: false, B: true, RhD: false } },
  'B+': { antigens: { A: false, B: true, RhD: true } },
  'AB-': { antigens: { A: true, B: true, RhD: false } },
  'AB+': { antigens: { A: true, B: true, RhD: true } },
};

function evaluateCrossMatch(donor, recipient) {
  const dProf = BLOOD_PROFILES[donor];
  const rProf = BLOOD_PROFILES[recipient];
  const dLbl = DISPLAY_LABEL[donor];
  const rLbl = DISPLAY_LABEL[recipient];

  const aboConflicts = [];
  if (dProf.antigens.A && !rProf.antigens.A) {
    aboConflicts.push('Anti-A antibodies react with donor A antigens');
  }
  if (dProf.antigens.B && !rProf.antigens.B) {
    aboConflicts.push('Anti-B antibodies react with donor B antigens');
  }
  const rhConflict = dProf.antigens.RhD && !rProf.antigens.RhD;

  if (aboConflicts.length === 0 && !rhConflict) {
    let reason = `${rLbl} recipient plasma carries no antibodies targeting ${dLbl} red cell antigens.`;
    if (donor === recipient) {
      reason = `Identical ABO and Rh(D) phenotype (${dLbl}) matches donor and recipient red cells.`;
    } else if (donor === 'O-') {
      reason = `O− red cells lack A, B, and Rh(D) surface antigens for ${rLbl} recipients.`;
    } else if (recipient === 'AB+') {
      reason = `AB+ recipient plasma lacks Anti-A, Anti-B, and Anti-D antibodies for ${dLbl} red cells.`;
    }
    return { compatible: true, reason };
  }

  if (aboConflicts.length > 0 && rhConflict) {
    return {
      compatible: false,
      reason: `${aboConflicts.join(' and ')}; Rh(D)+ red cells also risk sensitization in an Rh− recipient.`,
    };
  }
  if (aboConflicts.length > 0) {
    return {
      compatible: false,
      reason: `${aboConflicts.join(' and ')}, risking hemolytic reaction.`,
    };
  }
  return {
    compatible: false,
    reason: `Donor Rh(D)+ red cells introduce D antigens to an Rh− recipient.`,
  };
}

const CheckIcon = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const CloseIcon = ({ className = 'w-3.5 h-3.5' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

const CompatibilityRail = ({
  role,
  ariaLabel,
  view,
  pinnedType,
  matchedSet,
  pairVerdict,
  portRefs,
  touchSlideRef,
  onTogglePin,
  onHover,
  onLeave,
  onTouchStart,
  onTouchMove,
  onTouchEnd,
}) => {
  const isDonor = role === 'donor';
  const matchMap = isDonor ? RBC_DONATES_TO : RBC_RECEIVES_FROM;

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
      className="relative z-10 w-[104px] sm:w-[196px] md:w-[224px] flex flex-col gap-2 [@media(hover:none)]:touch-none"
    >
      {BLOOD_ORDER.map((type) => {
        const list = matchMap[type];
        const isUniv = list.length === 8;
        const isPinned = pinnedType === type;
        const viewTarget = isDonor ? view.donor : view.recipient;

        let isDimmed = false;
        let isActive = false;
        let isLinked = false;
        let isPairSafe = false;
        let isPairBlocked = false;

        if (view.kind === role) {
          if (viewTarget === type) isActive = true;
          else isDimmed = true;
        } else if (view.kind === (isDonor ? 'recipient' : 'donor')) {
          if (matchedSet.has(type)) isLinked = true;
          else isDimmed = true;
        } else if (view.kind === 'pair') {
          if (viewTarget === type) {
            if (pairVerdict?.compatible) isPairSafe = true;
            else isPairBlocked = true;
          } else {
            isDimmed = true;
          }
        }

        const rowToneClass = isActive
          ? isDonor
            ? 'bg-rose-500/10 dark:bg-rose-500/15 border-rose-500/40'
            : 'bg-blue-500/10 dark:bg-sky-500/15 border-blue-500/40'
          : isLinked
          ? isDonor
            ? 'bg-blue-500/10 dark:bg-sky-500/15 border-blue-500/35'
            : 'bg-rose-500/10 dark:bg-rose-500/15 border-rose-500/35'
          : isPairSafe
          ? 'bg-emerald-500/10 dark:bg-emerald-500/15 border-emerald-500/40'
          : isPairBlocked
          ? 'bg-red-500/10 dark:bg-red-500/15 border-red-500/40'
          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] hover:bg-[var(--bg-surface-secondary)] hover:border-[var(--border-medium)]';

        const portToneClass = isActive
          ? isDonor
            ? 'bg-rose-600 dark:bg-rose-400 border-rose-600 scale-125'
            : 'bg-blue-600 dark:bg-sky-400 border-blue-600 scale-125'
          : isLinked
          ? isDonor
            ? 'bg-blue-600 dark:bg-sky-400 border-blue-600 scale-110'
            : 'bg-rose-600 dark:bg-rose-400 border-rose-600 scale-110'
          : isPairSafe
          ? 'bg-emerald-600 dark:bg-emerald-400 border-emerald-600 scale-125'
          : isPairBlocked
          ? 'bg-red-600 dark:bg-red-400 border-red-600 scale-125'
          : 'bg-[var(--bg-surface-secondary)] border-[var(--border-strong)]';

        const labelBlock = (
          <div className={`flex items-center gap-1.5 sm:gap-2 min-w-0 ${isDonor ? '' : 'justify-end'}`}>
            {isDonor && isPinned && (
              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400 shrink-0" />
            )}
            {!isDonor && isLinked && (
              <CheckIcon className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            {!isDonor && isUniv && (
              <span className="hidden sm:inline font-mono text-[11px] font-medium text-blue-600 dark:text-sky-400">
                Universal
              </span>
            )}
            <span className="font-semibold text-[13px] sm:text-[15px] tabular-nums leading-none text-[var(--text-primary)]">
              {DISPLAY_LABEL[type]}
            </span>
            {isDonor && isUniv && (
              <span className="hidden sm:inline font-mono text-[11px] font-medium text-rose-600 dark:text-rose-400">
                Universal
              </span>
            )}
            {isDonor && isLinked && (
              <CheckIcon className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
            )}
            {!isDonor && isPinned && (
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-sky-400 shrink-0" />
            )}
          </div>
        );

        const portBlock = (
          <div className="flex items-center gap-2 shrink-0">
            {isDonor && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {list.length}/8
              </span>
            )}
            <span
              ref={(el) => {
                portRefs.current[type] = el;
              }}
              className={`w-2.5 h-2.5 rounded-full border transition-transform duration-150 ${portToneClass}`}
            />
            {!isDonor && (
              <span className="font-mono text-[11px] tabular-nums text-[var(--text-muted)]">
                {list.length}/8
              </span>
            )}
          </div>
        );

        return (
          <button
            key={type}
            type="button"
            data-compat-role={role}
            data-compat-type={type}
            onClick={() => {
              if (touchSlideRef.current.moved) return;
              onTogglePin(type);
            }}
            onTouchStart={(e) => onTouchStart(role, type, e)}
            onPointerEnter={(e) => {
              if (e.pointerType !== 'mouse') return;
              onHover(type);
            }}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'mouse') return;
              onLeave(type);
            }}
            className={`group relative w-full min-h-[44px] h-[44px] px-2.5 sm:px-3.5 rounded-xl flex items-center justify-between gap-2 cursor-pointer border transition-all duration-150 ${
              isDonor ? 'text-left' : 'text-right'
            } ${isDimmed ? 'opacity-30' : 'opacity-100'} ${rowToneClass}`}
          >
            {isDonor ? (
              <>
                {labelBlock}
                {portBlock}
              </>
            ) : (
              <>
                {portBlock}
                {labelBlock}
              </>
            )}
          </button>
        );
      })}
    </div>
  );
};

export const BloodCompatibility = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const [pinnedDonor, setPinnedDonor] = useState(null);
  const [pinnedRecipient, setPinnedRecipient] = useState(null);
  const [hoverDonor, setHoverDonor] = useState(null);
  const [hoverRecipient, setHoverRecipient] = useState(null);

  const stageRef = useRef(null);
  const donorPortRefs = useRef({});
  const recipientPortRefs = useRef({});
  const touchSlideRef = useRef({ active: false, moved: false, startX: 0, startY: 0, role: null, type: null });

  const [portCoords, setPortCoords] = useState({ donors: {}, recipients: {}, width: 0, height: 0 });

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

    if (Math.abs(touch.clientX - state.startX) > 8 || Math.abs(touch.clientY - state.startY) > 8) {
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

  const cubicPath = (p1, p2) => {
    if (!p1 || !p2) return '';
    const tension = (p2.x - p1.x) * 0.46;
    return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} C ${(p1.x + tension).toFixed(2)} ${p1.y.toFixed(2)}, ${(p2.x - tension).toFixed(2)} ${p2.y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  };

  const donorColor = isDark ? '#FB7185' : '#E11D48';
  const recColor = isDark ? '#38BDF8' : '#2563EB';
  const matchColor = isDark ? '#10B981' : '#059669';
  const conflictColor = isDark ? '#FB7185' : '#DC2626';
  const weaveStroke = isDark ? '#E5E7EB' : '#18181B';
  const idleOpacity = isDark ? 0.14 : 0.11;
  const dimOpacity = 0.035;

  const matchedRecipients = useMemo(() => {
    if (view.kind === 'donor') return new Set(RBC_DONATES_TO[view.donor]);
    return new Set();
  }, [view]);

  const matchedDonors = useMemo(() => {
    if (view.kind === 'recipient') return new Set(RBC_RECEIVES_FROM[view.recipient]);
    return new Set();
  }, [view]);

  const midPoint = useMemo(() => {
    if (view.kind === 'pair' && portCoords.donors[view.donor] && portCoords.recipients[view.recipient]) {
      const p1 = portCoords.donors[view.donor];
      const p2 = portCoords.recipients[view.recipient];
      return { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
    }
    return null;
  }, [view, portCoords]);

  const desktopInstruction =
    view.kind === 'pair'
      ? view.isLockedPair
        ? 'Cross-match locked'
        : 'Cross-match preview · Click to lock'
      : pinnedDonor
      ? `Donor ${DISPLAY_LABEL[pinnedDonor]} pinned · Click recipient`
      : pinnedRecipient
      ? `Recipient ${DISPLAY_LABEL[pinnedRecipient]} pinned · Click donor`
      : 'Hover to trace · Click both sides to cross-match';

  const mobileInstruction =
    view.kind === 'pair'
      ? view.isLockedPair
        ? 'Cross-match locked · Tap to reset'
        : 'Live cross-match · Tap to lock'
      : pinnedDonor
      ? `Donor ${DISPLAY_LABEL[pinnedDonor]} pinned · Tap recipient`
      : pinnedRecipient
      ? `Recipient ${DISPLAY_LABEL[pinnedRecipient]} pinned · Tap donor`
      : 'Slide or tap a blood group to trace';

  const activeSummary = useMemo(() => {
    if (view.kind === 'pair' && pairVerdict) {
      return {
        tone: pairVerdict.compatible ? 'safe' : 'conflict',
        headline: `${DISPLAY_LABEL[view.donor]} donor → ${DISPLAY_LABEL[view.recipient]} recipient: ${pairVerdict.compatible ? 'Compatible (PRBC)' : 'Incompatible'}`,
        detail: pairVerdict.reason,
      };
    }
    if (view.kind === 'donor') {
      const list = RBC_DONATES_TO[view.donor].map((g) => DISPLAY_LABEL[g]).join(', ');
      return {
        tone: 'neutral',
        headline: `${DISPLAY_LABEL[view.donor]} red cells can donate to ${RBC_DONATES_TO[view.donor].length} groups`,
        detail: `Eligible recipients (PRBC): ${list}.`,
      };
    }
    if (view.kind === 'recipient') {
      const list = RBC_RECEIVES_FROM[view.recipient].map((g) => DISPLAY_LABEL[g]).join(', ');
      return {
        tone: 'neutral',
        headline: `${DISPLAY_LABEL[view.recipient]} recipients can receive from ${RBC_RECEIVES_FROM[view.recipient].length} groups`,
        detail: `Eligible donors (PRBC): ${list}.`,
      };
    }
    return {
      tone: 'neutral',
      headline: 'Red blood cell (PRBC) compatibility guide',
      detail: 'Whole blood requires ABO-identical matching. Hospital blood banks always perform final cross-matching.',
    };
  }, [view, pairVerdict]);

  return (
    <section
      id="blood-compatibility"
      className="relative py-[clamp(3.5rem,5vw+1.5rem,6rem)] border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)] transition-colors duration-200"
    >
      <div className="max-w-content-fluid mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-8 sm:mb-10">
          <h2 className="text-[clamp(1.75rem,3vw+1rem,2.5rem)] font-semibold text-[var(--text-primary)] tracking-tight leading-[1.15]">
            Blood compatibility
          </h2>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Interactive packed red blood cell (PRBC) donor-to-recipient matching chart
          </p>
        </div>

        <div className="w-full max-w-[1060px] mx-auto rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--card-shadow)] relative">
          <div className="px-3 sm:px-6 pt-5 sm:pt-6 pb-5 sm:pb-6">
            {/* Column Headers */}
            <div className="mb-3 px-1">
              <div className="sm:hidden flex items-center justify-center gap-2 mb-2">
                <span className="text-xs font-medium text-[var(--text-muted)]">
                  {mobileInstruction}
                </span>
                {(pinnedDonor || pinnedRecipient) && (
                  <button
                    type="button"
                    onClick={resetPins}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-primary)] cursor-pointer shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="w-[104px] sm:w-[196px] md:w-[224px] flex items-center justify-between shrink-0">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-600 dark:bg-rose-400" />
                    <span className="hidden sm:inline">Donor gives</span>
                    <span className="sm:hidden">Donor</span>
                  </span>
                  <span className="hidden sm:inline text-xs font-medium text-[var(--text-muted)]">
                    Matches
                  </span>
                </div>

                <div className="hidden sm:flex flex-1 items-center justify-center gap-2 px-2 min-w-0">
                  <span className="text-xs font-medium text-[var(--text-muted)] truncate">
                    {desktopInstruction}
                  </span>
                  {(pinnedDonor || pinnedRecipient) && (
                    <button
                      type="button"
                      onClick={resetPins}
                      className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium bg-[var(--bg-surface-secondary)] border border-[var(--border-medium)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
                      title="Clear selections (Esc)"
                    >
                      <span>Reset</span>
                      <kbd className="font-mono text-[11px] px-1 rounded bg-[var(--bg-surface)] text-[var(--text-muted)]">
                        Esc
                      </kbd>
                    </button>
                  )}
                </div>

                <div className="w-[104px] sm:w-[196px] md:w-[224px] flex items-center justify-between shrink-0">
                  <span className="hidden sm:inline text-xs font-medium text-[var(--text-muted)]">
                    Matches
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-sky-400 ml-auto sm:ml-0">
                    <span className="hidden sm:inline">Recipient receives</span>
                    <span className="sm:hidden">Recipient</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-sky-400" />
                  </span>
                </div>
              </div>
            </div>

            {/* Stage */}
            <div ref={stageRef} className="relative flex items-stretch justify-between select-none min-h-[380px]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-[104px] right-[104px] sm:left-[196px] sm:right-[196px] md:left-[224px] md:right-[224px] rounded-xl opacity-15 bg-[radial-gradient(#888_1px,transparent_1px)] [background-size:16px_16px]"
              />

              <CompatibilityRail
                role="donor"
                ariaLabel="Donor Blood Groups"
                view={view}
                pinnedType={pinnedDonor}
                matchedSet={matchedDonors}
                pairVerdict={pairVerdict}
                portRefs={donorPortRefs}
                touchSlideRef={touchSlideRef}
                onTogglePin={(type) => setPinnedDonor((prev) => (prev === type ? null : type))}
                onHover={(type) => {
                  setHoverDonor(type);
                  setHoverRecipient(null);
                }}
                onLeave={(type) => {
                  if (hoverDonor === type) setHoverDonor(null);
                }}
                onTouchStart={handleRailTouchStart}
                onTouchMove={handleRailTouchMove}
                onTouchEnd={handleRailTouchEnd}
              />

              {/* SVG Connectors */}
              <svg
                className="pointer-events-none absolute inset-0 w-full h-full z-0 overflow-visible"
                viewBox={`0 0 ${portCoords.width || 100} ${portCoords.height || 100}`}
              >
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
                          strokeWidth={view.kind === 'idle' ? 1.2 : 1}
                          opacity={view.kind === 'idle' ? idleOpacity : dimOpacity}
                        />
                      );
                    })
                  )}
                </g>

                <g>
                  {view.kind === 'donor' &&
                    portCoords.donors[view.donor] &&
                    RBC_DONATES_TO[view.donor].map((recipient) => {
                      const p1 = portCoords.donors[view.donor];
                      const p2 = portCoords.recipients[recipient];
                      if (!p1 || !p2) return null;
                      return (
                        <path
                          key={`spotlight-${recipient}`}
                          d={cubicPath(p1, p2)}
                          fill="none"
                          stroke={donorColor}
                          strokeWidth="2"
                          opacity="0.9"
                          strokeLinecap="round"
                        />
                      );
                    })}

                  {view.kind === 'recipient' &&
                    portCoords.recipients[view.recipient] &&
                    RBC_RECEIVES_FROM[view.recipient].map((donor) => {
                      const p1 = portCoords.donors[donor];
                      const p2 = portCoords.recipients[view.recipient];
                      if (!p1 || !p2) return null;
                      return (
                        <path
                          key={`spotlight-${donor}`}
                          d={cubicPath(p1, p2)}
                          fill="none"
                          stroke={recColor}
                          strokeWidth="2"
                          opacity="0.9"
                          strokeLinecap="round"
                        />
                      );
                    })}

                  {view.kind === 'pair' &&
                    pairVerdict &&
                    portCoords.donors[view.donor] &&
                    portCoords.recipients[view.recipient] && (() => {
                      const p1 = portCoords.donors[view.donor];
                      const p2 = portCoords.recipients[view.recipient];
                      const d = cubicPath(p1, p2);
                      return pairVerdict.compatible ? (
                        <path
                          key="pair-compatible"
                          d={d}
                          fill="none"
                          stroke={matchColor}
                          strokeWidth="2.5"
                          strokeLinecap="round"
                        />
                      ) : (
                        <path
                          key="pair-conflict"
                          d={d}
                          fill="none"
                          stroke={conflictColor}
                          strokeWidth="2"
                          strokeDasharray="6 5"
                          strokeLinecap="round"
                        />
                      );
                    })()}
                </g>
              </svg>

              {view.kind === 'pair' && pairVerdict && midPoint && (
                <div
                  style={{ left: `${midPoint.x}px`, top: `${midPoint.y}px` }}
                  className={`pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ring-4 ring-[var(--bg-surface)] ${
                    pairVerdict.compatible ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                  }`}
                >
                  {pairVerdict.compatible ? <CheckIcon /> : <CloseIcon />}
                  <span>{pairVerdict.compatible ? 'Compatible' : 'Incompatible'}</span>
                </div>
              )}

              <CompatibilityRail
                role="recipient"
                ariaLabel="Recipient Blood Groups"
                view={view}
                pinnedType={pinnedRecipient}
                matchedSet={matchedRecipients}
                pairVerdict={pairVerdict}
                portRefs={recipientPortRefs}
                touchSlideRef={touchSlideRef}
                onTogglePin={(type) => setPinnedRecipient((prev) => (prev === type ? null : type))}
                onHover={(type) => {
                  setHoverRecipient(type);
                  setHoverDonor(null);
                }}
                onLeave={(type) => {
                  if (hoverRecipient === type) setHoverRecipient(null);
                }}
                onTouchStart={handleRailTouchStart}
                onTouchMove={handleRailTouchMove}
                onTouchEnd={handleRailTouchEnd}
              />
            </div>
          </div>

          {/* Clinical Summary Strip */}
          <div
            className={`px-4 sm:px-6 py-3.5 border-t border-[var(--border-subtle)] text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              activeSummary.tone === 'safe'
                ? 'bg-emerald-500/[0.06]'
                : activeSummary.tone === 'conflict'
                ? 'bg-red-500/[0.06]'
                : 'bg-[var(--bg-surface-secondary)]/50'
            }`}
          >
            <span className="font-medium text-[var(--text-primary)]">{activeSummary.headline}</span>
            <span className="text-[var(--text-secondary)]">{activeSummary.detail}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
