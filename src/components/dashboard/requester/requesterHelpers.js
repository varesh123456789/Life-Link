import { COMPONENT_LABELS, REQUEST_COMPONENTS } from '../../../utils/bloodCompatibility';

export const STATUS_CONFIG = {
  open: {
    label: 'Awaiting Donor',
    badgeVariant: 'info',
    indicatorClass: 'bg-sky-500',
    description: 'Requisition broadcasted across voluntary donor network. Awaiting response.',
  },
  matched: {
    label: 'Donor Standby',
    badgeVariant: 'warning',
    indicatorClass: 'bg-amber-500',
    description: 'Voluntary donor has confirmed match. Ready for hospital coordination.',
  },
  fulfilled: {
    label: 'Collected / Complete',
    badgeVariant: 'success',
    indicatorClass: 'bg-emerald-500',
    description: 'Blood collection verified and completed at designated facility.',
  },
  cancelled: {
    label: 'Cancelled',
    badgeVariant: 'danger',
    indicatorClass: 'bg-zinc-400',
    description: 'This emergency requisition was cancelled prior to fulfillment.',
  },
};

export const URGENCY_STYLES = {
  critical: {
    label: 'Critical',
    dotClass: 'bg-red-600',
    tagClass: 'bg-red-500/10 text-red-700 dark:text-red-400 border border-red-500/30',
  },
  high: {
    label: 'High',
    dotClass: 'bg-amber-500',
    tagClass: 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/30',
  },
  normal: {
    label: 'Routine',
    dotClass: 'bg-slate-400',
    tagClass: 'bg-slate-500/10 text-slate-700 dark:text-slate-400 border border-slate-500/20',
  },
};

export const URGENCY_OPTIONS = ['normal', 'high', 'critical'];

export const COMPONENT_OPTIONS = [
  {
    value: REQUEST_COMPONENTS.WHOLE_BLOOD,
    label: COMPONENT_LABELS[REQUEST_COMPONENTS.WHOLE_BLOOD],
    hint: 'Same ABO group required (Rh- compatible with Rh+). Contains donor plasma.',
  },
  {
    value: REQUEST_COMPONENTS.PACKED_RED_CELLS,
    label: COMPONENT_LABELS[REQUEST_COMPONENTS.PACKED_RED_CELLS],
    hint: 'Uses red-cell ABO/Rh compatibility (e.g. O- donors eligible). Exact group ranked first.',
  },
];

export const EMPTY_FORM = {
  blood_group: '',
  component: REQUEST_COMPONENTS.WHOLE_BLOOD,
  units: 1,
  urgency: '',
  dest_blood_bank_id: '',
  dest_blood_bank_name: '',
  dest_city: '',
  dest_state: '',
  dest_source: '',
  note: '',
};

export const HOSPITAL_CROSSMATCH_NOTICE =
  'Donor compatibility only guides outreach. The hospital blood bank performs final ABO/Rh and compatibility cross-matching before transfusion.';

export function formatComponentLabel(component) {
  return COMPONENT_LABELS[component] || COMPONENT_LABELS[REQUEST_COMPONENTS.WHOLE_BLOOD];
}

// Extract destination prefix from note: "[BloodBank: <name> | <city>, <state>]\n<clinical note>"
export function parseNoteDestination(note) {
  if (!note) return { destName: '', destCity: '', destState: '', clinicalNote: '' };
  const match = note.match(/^\[BloodBank:\s*([^|]+?)\s*\|\s*([^,\]]+?)(?:,\s*([^\]]+))?\]\s*\n?([\s\S]*)$/);
  if (!match) return { destName: '', destCity: '', destState: '', clinicalNote: note };
  return {
    destName: match[1].trim(),
    destCity: match[2].trim(),
    destState: (match[3] || '').trim(),
    clinicalNote: match[4].trim(),
  };
}

// Calculate data freshness and identify stale stock reports (> 7 days)
export function getStockFreshness(lastUpdated) {
  if (!lastUpdated) return { isStale: false, ageDays: null, dateStr: null };
  const updated = new Date(lastUpdated);
  const now = new Date();
  const diffMs = now.getTime() - updated.getTime();
  const ageDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const dateStr = updated.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  return {
    isStale: ageDays > 7,
    ageDays: Math.max(0, ageDays),
    dateStr,
  };
}
