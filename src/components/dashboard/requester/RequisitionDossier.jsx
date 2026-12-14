import { Link } from 'react-router-dom';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { getReliabilityBadge } from '../../../utils/reliability';
import {
  STATUS_CONFIG,
  URGENCY_STYLES,
  HOSPITAL_CROSSMATCH_NOTICE,
  formatComponentLabel,
} from './requesterHelpers';

export const RequisitionDossier = ({
  loading,
  activeRecord,
  activeParsed,
  acceptedMatches,
  reliabilityByDonor,
  outcomeLoading,
  onSetConfirmOutcome,
  onBackToQueue,
}) => {
  return (
    <section className="space-y-4">
      <div className="lg:hidden pb-1">
        <button
          type="button"
          onClick={onBackToQueue}
          className="text-xs font-medium text-[var(--color-primary)] flex items-center gap-1.5 cursor-pointer py-1"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
          <span>Back to requisition queue</span>
        </button>
      </div>

      {loading ? (
        <div className="border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-surface)] p-8 text-center">
          <div className="space-y-4 max-w-md mx-auto">
            <div className="h-6 bg-[var(--bg-surface-secondary)] rounded-md w-1/2 mx-auto" />
            <div className="h-20 bg-[var(--bg-surface-secondary)] rounded-lg" />
            <div className="h-28 bg-[var(--bg-surface-secondary)] rounded-lg" />
          </div>
          <p className="text-xs text-[var(--text-muted)] font-mono mt-4">
            Loading requisition dossier…
          </p>
        </div>
      ) : activeRecord ? (
        <div className="border border-[var(--border-subtle)] rounded-xl bg-[var(--bg-surface)] overflow-hidden divide-y divide-[var(--border-subtle)]">
          {/* Dossier Header */}
          <div className="p-5 sm:p-6 bg-[var(--bg-surface-secondary)]/40 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-[var(--color-primary)]">
                  Patient requisition record
                </span>
                <span className="text-xs text-[var(--text-muted)] font-mono tabular-nums">
                  #{activeRecord.id.slice(0, 8).toUpperCase()}
                </span>
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1 tabular-nums">
                Logged on {new Date(activeRecord.created_at).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className={`text-xs font-medium px-2.5 py-1 rounded-md ${
                (URGENCY_STYLES[activeRecord.urgency_level] || URGENCY_STYLES.normal).tagClass
              }`}>
                {(URGENCY_STYLES[activeRecord.urgency_level] || URGENCY_STYLES.normal).label} urgency
              </span>

              <Badge variant={(STATUS_CONFIG[activeRecord.status] || STATUS_CONFIG.open).badgeVariant} size="sm">
                {(STATUS_CONFIG[activeRecord.status] || STATUS_CONFIG.open).label}
              </Badge>
            </div>
          </div>

          {/* Blood Requirement & Clinical Facility */}
          <div className="p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 rounded-xl bg-[var(--bg-surface-secondary)]/50 border border-[var(--border-subtle)]">
              <div>
                <span className="text-xs text-[var(--text-muted)] font-medium">
                  Required blood product
                </span>
                <div className="flex items-baseline gap-2 mt-1 tabular-nums">
                  <span className="font-mono text-3xl sm:text-4xl font-semibold text-red-600 dark:text-red-500">
                    {activeRecord.blood_group}
                  </span>
                  <span className="text-base sm:text-lg font-medium text-[var(--text-primary)]">
                    · {activeRecord.units_required} Unit{activeRecord.units_required !== 1 ? 's' : ''} ({formatComponentLabel(activeRecord.component)})
                  </span>
                </div>
              </div>

              <div className="text-xs text-[var(--text-secondary)] sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0 border-[var(--border-subtle)]">
                <div className="font-semibold text-[var(--text-primary)]">
                  {activeRecord.status === 'open'
                    ? 'Broadcasting to donors'
                    : activeRecord.status === 'matched'
                    ? 'Donor standby confirmed'
                    : activeRecord.status === 'fulfilled'
                    ? 'Transfusion completed'
                    : 'Requisition cancelled'}
                </div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5 max-w-xs">
                  {(STATUS_CONFIG[activeRecord.status] || STATUS_CONFIG.open).description}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300">
              {HOSPITAL_CROSSMATCH_NOTICE}
            </div>

            {/* Designated Transfusion Facility */}
            <div className="space-y-1.5">
              <div className="text-xs text-[var(--text-muted)] font-medium">
                Designated transfusion facility
              </div>
              <div className="text-base font-semibold text-[var(--text-primary)]">
                {activeParsed?.destName || 'Hospital Blood Bank Unit'}
              </div>
              <div className="text-xs text-[var(--text-secondary)] flex items-center gap-1.5">
                <svg className="w-4 h-4 text-[var(--text-muted)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                <span>{[activeParsed?.destCity, activeParsed?.destState].filter(Boolean).join(', ') || 'Regional Facility'}</span>
              </div>

              {activeParsed?.clinicalNote && (
                <div className="mt-3 p-3.5 rounded-lg bg-[var(--bg-surface-secondary)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)]">
                  <span className="font-semibold text-[var(--text-primary)]">Clinical note: </span>
                  &ldquo;{activeParsed.clinicalNote}&rdquo;
                </div>
              )}
            </div>

            {/* Coordination Status Stepper */}
            <div className="pt-2">
              <div className="text-xs text-[var(--text-muted)] font-medium mb-3">
                Requisition fulfillment pipeline
              </div>
              {activeRecord.status === 'cancelled' ? (
                <div className="p-3.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 font-medium">
                    <span className="w-2 h-2 rounded-full bg-red-500" />
                    <span>Requisition terminated (cancelled)</span>
                  </div>
                  <span className="text-xs font-mono text-red-600/90 dark:text-red-400/90">
                    Historical record · Closed prior to transfusion
                  </span>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div className="p-3 rounded-lg border text-center font-medium bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400">
                    <div>1. Broadcasted</div>
                    <div className="text-xs font-normal font-mono tabular-nums opacity-80 mt-0.5">
                      {new Date(activeRecord.created_at).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div
                    className={`p-3 rounded-lg border text-center font-medium ${
                      activeRecord.status === 'matched' || activeRecord.status === 'fulfilled'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                        : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    <div>2. Donor standby</div>
                    <div className="text-xs font-normal font-mono tabular-nums opacity-80 mt-0.5">
                      {acceptedMatches.length > 0
                        ? `${acceptedMatches.length} Standby`
                        : activeRecord.status === 'matched'
                        ? 'Matched'
                        : 'Awaiting match'}
                    </div>
                  </div>
                  <div
                    className={`p-3 rounded-lg border text-center font-medium ${
                      activeRecord.status === 'fulfilled'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                        : 'bg-[var(--bg-surface-secondary)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    <div>3. Collected</div>
                    <div className="text-xs font-normal font-mono opacity-80 mt-0.5">
                      {activeRecord.status === 'fulfilled' ? 'Verified' : 'Pending'}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Matched Donors Section */}
          <div className="p-5 sm:p-6 space-y-4 bg-[var(--bg-surface-secondary)]/20">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-2 tabular-nums">
                <span className={`w-2 h-2 rounded-full ${acceptedMatches.length > 0 ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                <span>Matched donors on standby ({acceptedMatches.length})</span>
              </div>
              <span className="text-xs text-[var(--text-muted)]">
                Coordinate collection on arrival
              </span>
            </div>

            {acceptedMatches.length === 0 ? (
              <div className="p-5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-secondary)] space-y-2">
                {activeRecord.status === 'open' ? (
                  <>
                    <p>
                      Active broadcast in progress for <strong className="text-[var(--text-primary)]">{activeRecord.blood_group}</strong> ({formatComponentLabel(activeRecord.component)}). The instant a compatible voluntary donor accepts this requisition, their verified contact details and reliability score will appear here.
                    </p>
                    <div className="pt-2 flex items-center gap-2">
                      <Link
                        to="/directory"
                        className="inline-flex items-center gap-1 text-[var(--color-primary)] font-medium hover:underline"
                      >
                        <span>Search alternative blood banks for backup stock</span>
                        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
                      </Link>
                    </div>
                  </>
                ) : (
                  <p className="text-[var(--text-muted)]">No active donor standby records for this requisition.</p>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {acceptedMatches.map((m) => {
                  const rel = getReliabilityBadge(reliabilityByDonor[m.donor_id]);
                  return (
                    <div
                      key={m.id}
                      className="p-4 rounded-xl bg-[var(--bg-surface)] border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[var(--text-primary)]">
                            {m.users?.name || 'Voluntary Donor'}
                          </span>
                          <Badge variant={rel.variant} size="xs">
                            {rel.text} ({rel.score}/100)
                          </Badge>
                          {m.match_score != null && (
                            <span className="text-xs font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                              {m.match_score}% match
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                          Direct phone line:{' '}
                          {m.users?.phone ? (
                            <a
                              href={`tel:${m.users.phone}`}
                              className="font-semibold text-[var(--text-primary)] underline hover:text-[var(--color-primary)]"
                            >
                              {m.users.phone}
                            </a>
                          ) : (
                            <span>Coordinate via Hospital Coordinator</span>
                          )}
                        </div>
                      </div>

                      {activeRecord.status === 'matched' && (
                        <div className="flex items-center gap-2 self-end sm:self-auto">
                          <Button
                            variant="success"
                            size="sm"
                            disabled={!!outcomeLoading}
                            onClick={() =>
                              onSetConfirmOutcome({
                                requestId: activeRecord.id,
                                donorId: m.donor_id,
                                donorName: m.users?.name || 'the donor',
                                outcome: 'completed',
                              })
                            }
                            className="text-xs py-1.5 px-3 font-medium inline-flex items-center gap-1.5"
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                            <span>Confirm donated</span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={!!outcomeLoading}
                            onClick={() =>
                              onSetConfirmOutcome({
                                requestId: activeRecord.id,
                                donorId: m.donor_id,
                                donorName: m.users?.name || 'the donor',
                                outcome: 'no_show',
                              })
                            }
                            className="text-xs py-1.5 px-2.5 text-red-600 dark:text-red-400 font-medium"
                          >
                            No-show
                          </Button>
                        </div>
                      )}
                      {activeRecord.status === 'cancelled' && (
                        <span className="text-xs font-mono text-[var(--text-muted)]">
                          Requisition cancelled — matching closed
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Dossier Footer Actions */}
          <div className="p-4 sm:p-5 bg-[var(--bg-surface)] flex items-center justify-between gap-3 text-xs">
            <Link
              to="/directory"
              className="text-[var(--text-secondary)] hover:text-[var(--color-primary)] font-medium flex items-center gap-1.5"
            >
              <svg className="w-4 h-4 text-[var(--color-primary)] shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
              <span>Search blood bank directory for alternatives</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="border border-dashed border-[var(--border-medium)] rounded-xl p-12 text-center bg-[var(--bg-surface)]">
          <p className="text-xs text-[var(--text-muted)] font-mono">
            Select a requisition from the queue to inspect coordination details.
          </p>
        </div>
      )}
    </section>
  );
};
