import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { Modal } from '../../common/Modal';
import { BLOOD_GROUPS } from '../../../utils/bloodGroups';
import { REQUEST_COMPONENTS } from '../../../utils/bloodCompatibility';
import {
  URGENCY_OPTIONS,
  COMPONENT_OPTIONS,
  HOSPITAL_CROSSMATCH_NOTICE,
  getStockFreshness,
} from './requesterHelpers';

export const RequisitionModal = ({
  isOpen,
  onClose,
  submitting,
  reqModalStage,
  setReqModalStage,
  stage1BloodGroup,
  setStage1BloodGroup,
  stage1City,
  setStage1City,
  stage1Stock,
  stage1StockLoading,
  form,
  setForm,
  formError,
  bbQuery,
  setBbQuery,
  bbPickerOpen,
  setBbPickerOpen,
  pickerResults,
  onSubmit,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        reqModalStage === 1
          ? 'Stage 1: Check Regional Blood Bank Stocks'
          : 'Stage 2: Emergency Volunteer Donor Requisition'
      }
      description={
        reqModalStage === 1
          ? 'Check availability at certified facilities and call facility direct lines before escalating to an emergency volunteer donor dispatch.'
          : 'Broadcast an emergency requisition across compatible registered voluntary donors in the facility city or district.'
      }
      size="lg"
    >
      {reqModalStage === 1 ? (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Target blood group
              </label>
              <select
                value={stage1BloodGroup}
                onChange={(e) => setStage1BloodGroup(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="">Select blood group</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Facility city / district
              </label>
              <input
                type="text"
                value={stage1City}
                onChange={(e) => setStage1City(e.target.value)}
                placeholder="Pune, Mumbai, Delhi"
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="border border-[var(--border-subtle)] rounded-xl p-3 max-h-64 overflow-y-auto divide-y divide-[var(--border-subtle)] bg-[var(--bg-surface-secondary)]/40 text-xs">
            {stage1StockLoading ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-[var(--text-muted)] font-mono">
                  Querying live regional stock feeds for {stage1BloodGroup}…
                </p>
              </div>
            ) : !stage1BloodGroup ? (
              <div className="py-6 px-4 text-center space-y-2 bg-[var(--bg-surface)] rounded-lg border border-[var(--border-subtle)]">
                <div className="w-10 h-10 rounded-lg bg-red-600/10 text-red-600 dark:text-red-400 mx-auto flex items-center justify-center">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 2C6.5 7.5 4 11.5 4 15a8 8 0 0 0 16 0c0-3.5-2.5-7.5-8-13z"/></svg>
                </div>
                <p className="font-semibold text-[var(--text-primary)]">Select patient blood group</p>
                <p className="text-xs text-[var(--text-muted)]">
                  Stock feeds are group-specific. Select a blood group above to check verified inventory in {stage1City || 'your facility area'}.
                </p>
              </div>
            ) : !stage1City ? (
              <p className="text-center py-6 text-[var(--text-muted)]">
                Enter patient&apos;s facility city or district to check real-time availability.
              </p>
            ) : stage1Stock.length === 0 ? (
              <div className="text-center py-6 space-y-1">
                <p className="font-semibold text-[var(--text-primary)]">No indexed blood banks found for &ldquo;{stage1City}&rdquo;</p>
                <p className="text-xs text-[var(--text-muted)]">Proceed directly to volunteer donor broadcast below.</p>
              </div>
            ) : (
              stage1Stock.slice(0, 10).map((b) => {
                const phone = b.phone;
                const compEntries = Object.entries(b.byComponent || {});
                const freshness = getStockFreshness(b.lastUpdated);

                return (
                  <div key={b.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)] truncate">{b.name}</span>
                        {b.verified && (
                          <Badge variant="success" size="xs">
                            Verified
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-[var(--text-muted)] truncate">
                        {b.address || b.city}
                      </div>

                      <div className="pt-1 flex flex-wrap items-center gap-1.5">
                        {b.totalUnits > 0 ? (
                          <>
                            {freshness.isStale ? (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-mono tabular-nums">
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                                <span>{b.totalUnits} units ({stage1BloodGroup}) · Stale ({freshness.ageDays}d old)</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 font-mono tabular-nums">
                                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
                                <span>{b.totalUnits} units available ({stage1BloodGroup})</span>
                              </span>
                            )}
                            {compEntries.length > 0 && (
                              <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                                [{compEntries.map(([comp, u]) => `${comp}: ${u}U`).join(', ')}]
                              </span>
                            )}
                          </>
                        ) : b.hasStockRecord ? (
                          freshness.isStale ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20 font-mono tabular-nums">
                              0 units · Stale record ({freshness.ageDays}d old)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 font-mono tabular-nums">
                              0 units available (confirmed)
                            </span>
                          )
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium bg-[var(--bg-surface)] text-[var(--text-muted)] border border-[var(--border-subtle)]">
                            Electronic feed unavailable · Call direct
                          </span>
                        )}

                        {freshness.dateStr && (
                          <span className={`text-xs tabular-nums ${freshness.isStale ? 'text-amber-600 dark:text-amber-400 font-medium' : 'text-[var(--text-muted)]'}`}>
                            · {freshness.isStale ? `Stale: ${freshness.dateStr}` : `Updated ${freshness.dateStr}`}
                          </span>
                        )}
                      </div>

                      {freshness.isStale && b.hasStockRecord && (
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                          Stock data is older than 7 days. Verify availability directly with the hospital before dispatch.
                        </p>
                      )}
                    </div>

                    {phone && (
                      <a
                        href={`tel:${phone}`}
                        className="shrink-0 self-start sm:self-center px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-medium)] text-xs font-mono font-medium tabular-nums text-[var(--text-primary)] hover:border-[var(--color-primary)] flex items-center gap-1.5"
                      >
                        <svg className="w-3.5 h-3.5 text-[var(--text-muted)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
                        <span>{phone}</span>
                      </a>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!stage1BloodGroup}
              onClick={() => {
                if (!stage1BloodGroup) return;
                setForm((prev) => ({
                  ...prev,
                  blood_group: stage1BloodGroup,
                  dest_city: stage1City || prev.dest_city,
                }));
                if (stage1City) {
                  setBbQuery(stage1City);
                }
                setReqModalStage(2);
              }}
              className="font-medium text-xs inline-flex items-center gap-1.5"
            >
              <span>Escalate to voluntary donors</span>
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 font-medium flex items-center gap-2">
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              <span>{formError}</span>
            </div>
          )}

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Blood group *
              </label>
              <select
                value={form.blood_group}
                onChange={(e) => setForm({ ...form, blood_group: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium text-[var(--text-primary)]"
              >
                <option value="">Select</option>
                {BLOOD_GROUPS.map((bg) => (
                  <option key={bg} value={bg}>{bg}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Units needed *
              </label>
              <input
                type="number"
                min="1"
                max="20"
                value={form.units}
                onChange={(e) => setForm({ ...form, units: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium tabular-nums text-[var(--text-primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Urgency level *
              </label>
              <select
                value={form.urgency}
                onChange={(e) => setForm({ ...form, urgency: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium text-[var(--text-primary)] capitalize"
              >
                <option value="">Select</option>
                {URGENCY_OPTIONS.map((u) => (
                  <option key={u} value={u} className="capitalize">{u}</option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Required blood component *
              </label>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {COMPONENT_OPTIONS.map((opt) => {
                  const selected = (form.component || REQUEST_COMPONENTS.WHOLE_BLOOD) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setForm({ ...form, component: opt.value })}
                      className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--color-primary)] bg-red-500/[0.05]'
                          : 'border-[var(--border-medium)] bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-secondary)]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[var(--text-primary)]">{opt.label}</div>
                      <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{opt.hint}</div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-2">
                {HOSPITAL_CROSSMATCH_NOTICE}
              </p>
            </div>

            {/* Facility Picker */}
            <div className="sm:col-span-3 relative">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Destination transfusion hospital / center *
              </label>

              {form.dest_blood_bank_id ? (
                <div className="p-3 rounded-lg border border-[var(--color-primary)]/40 bg-[var(--bg-surface-secondary)] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[var(--text-primary)]">{form.dest_blood_bank_name}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      {form.dest_city}{form.dest_state ? `, ${form.dest_state}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForm({
                        ...form,
                        dest_blood_bank_id: '',
                        dest_blood_bank_name: '',
                        dest_city: '',
                        dest_state: '',
                        dest_source: '',
                      });
                      setBbQuery('');
                      setBbPickerOpen(true);
                    }}
                    className="text-xs font-medium text-[var(--color-primary)] hover:underline cursor-pointer"
                  >
                    Change
                  </button>
                </div>
              ) : (
                <>
                  <input
                    type="text"
                    value={bbQuery}
                    onChange={(e) => {
                      setBbQuery(e.target.value);
                      setBbPickerOpen(true);
                    }}
                    onFocus={() => setBbPickerOpen(true)}
                    placeholder="Type hospital or city name"
                    className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-medium text-[var(--text-primary)]"
                  />

                  {bbPickerOpen && (
                    <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg shadow-lg text-xs divide-y divide-[var(--border-subtle)]">
                      {pickerResults.length === 0 ? (
                        <p className="p-3 text-[var(--text-muted)]">No verified facility found.</p>
                      ) : (
                        pickerResults.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => {
                              setForm({
                                ...form,
                                dest_blood_bank_id: b.id,
                                dest_blood_bank_name: b.name,
                                dest_city: b.city || '',
                                dest_state: b.state || '',
                                dest_source: b._source,
                              });
                              setBbQuery(b.name);
                              setBbPickerOpen(false);
                            }}
                            className="w-full text-left p-2.5 hover:bg-[var(--bg-surface-secondary)] cursor-pointer"
                          >
                            <div className="font-semibold text-[var(--text-primary)] truncate">{b.name}</div>
                            <div className="text-xs text-[var(--text-muted)] truncate">
                              {[b.city, b.state].filter(Boolean).join(', ')}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Clinical Notes */}
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Clinical indication / bed / ward details (optional)
              </label>
              <textarea
                rows="2"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="ICU Bed 4 emergency replacement for scheduled bypass"
                className="w-full px-3 py-2 bg-[var(--bg-surface)] border border-[var(--border-medium)] rounded-lg text-xs font-normal text-[var(--text-primary)]"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => setReqModalStage(1)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
              <span>Back to facilities</span>
            </button>

            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" loading={submitting} className="font-medium text-xs">
                Broadcast requisition
              </Button>
            </div>
          </div>
        </form>
      )}
    </Modal>
  );
};
