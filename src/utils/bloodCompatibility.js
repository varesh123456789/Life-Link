/**
 * Component-aware blood compatibility helpers matching clinical transfusion rules.
 *
 * Whole Blood contains donor plasma (anti-A / anti-B antibodies), so it requires an
 * identical ABO group (Rh-negative donors may donate to Rh-positive recipients).
 * Packed Red Blood Cells (PRBC) have most plasma removed and follow standard RBC
 * cross-ABO + Rh compatibility.
 *
 * IMPORTANT: Compatibility here only determines donor dispatch outreach. The
 * receiving hospital blood bank always performs the final laboratory cross-match
 * before any transfusion.
 */

export const REQUEST_COMPONENTS = {
  WHOLE_BLOOD: 'whole_blood',
  PACKED_RED_CELLS: 'packed_red_cells',
};

export const COMPONENT_LABELS = {
  [REQUEST_COMPONENTS.WHOLE_BLOOD]: 'Whole Blood',
  [REQUEST_COMPONENTS.PACKED_RED_CELLS]: 'Packed Red Blood Cells (PRBC)',
};

export const RBC_COMPATIBLE_DONORS = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-', 'O-'],
  'A+': ['A+', 'A-', 'O+', 'O-'],
  'B-': ['B-', 'O-'],
  'B+': ['B+', 'B-', 'O+', 'O-'],
  'AB-': ['AB-', 'A-', 'B-', 'O-'],
  'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
};

export const WHOLE_BLOOD_COMPATIBLE_DONORS = {
  'O-': ['O-'],
  'O+': ['O+', 'O-'],
  'A-': ['A-'],
  'A+': ['A+', 'A-'],
  'B-': ['B-'],
  'B+': ['B+', 'B-'],
  'AB-': ['AB-'],
  'AB+': ['AB+', 'AB-'],
};

export function normalizeRequestComponent(component) {
  const val = String(component || '').trim().toLowerCase();
  if (val === 'packed_red_cells' || val === 'prbc' || val === 'red_cells' || val === 'prc') {
    return REQUEST_COMPONENTS.PACKED_RED_CELLS;
  }
  return REQUEST_COMPONENTS.WHOLE_BLOOD;
}

/**
 * Returns donor blood groups eligible to donate for a given patient blood group and
 * blood component. Exact group is always listed first.
 */
export function getCompatibleDonorGroups(recipientBloodGroup, component = REQUEST_COMPONENTS.WHOLE_BLOOD) {
  const bg = String(recipientBloodGroup || '').trim().toUpperCase();
  const normalizedComponent = normalizeRequestComponent(component);
  const table =
    normalizedComponent === REQUEST_COMPONENTS.PACKED_RED_CELLS
      ? RBC_COMPATIBLE_DONORS
      : WHOLE_BLOOD_COMPATIBLE_DONORS;
  return table[bg] ? [...table[bg]] : [];
}

/**
 * Checks whether a donor blood group is compatible for a request's blood group and component.
 */
export function isDonorCompatible(donorBloodGroup, recipientBloodGroup, component = REQUEST_COMPONENTS.WHOLE_BLOOD) {
  const donorBg = String(donorBloodGroup || '').trim().toUpperCase();
  return getCompatibleDonorGroups(recipientBloodGroup, component).includes(donorBg);
}

/**
 * Ranks matched donors with exact blood group first, then compatible groups by descending score.
 */
export function rankCompatibleDonors(donors, recipientBloodGroup, component = REQUEST_COMPONENTS.WHOLE_BLOOD) {
  const recipientBg = String(recipientBloodGroup || '').trim().toUpperCase();
  const allowed = new Set(getCompatibleDonorGroups(recipientBg, component));

  return (donors || [])
    .filter((d) => allowed.has(String(d?.blood_group || '').trim().toUpperCase()))
    .slice()
    .sort((a, b) => {
      const aExact = String(a.blood_group || '').trim().toUpperCase() === recipientBg ? 1 : 0;
      const bExact = String(b.blood_group || '').trim().toUpperCase() === recipientBg ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      return (Number(b.score) || 0) - (Number(a.score) || 0);
    });
}
