import { describe, it, expect } from 'vitest';
import {
  REQUEST_COMPONENTS,
  getCompatibleDonorGroups,
  isDonorCompatible,
  rankCompatibleDonors,
} from '../bloodCompatibility';

describe('bloodCompatibility', () => {
  it('applies RBC cross-ABO + Rh rules for A+ Packed Red Blood Cells', () => {
    const groups = getCompatibleDonorGroups('A+', REQUEST_COMPONENTS.PACKED_RED_CELLS);
    expect(groups).toEqual(['A+', 'A-', 'O+', 'O-']);
    expect(isDonorCompatible('O-', 'A+', 'packed_red_cells')).toBe(true);
    expect(isDonorCompatible('B+', 'A+', 'packed_red_cells')).toBe(false);
  });

  it('restricts O- Packed Red Blood Cells strictly to O- donors', () => {
    expect(getCompatibleDonorGroups('O-', REQUEST_COMPONENTS.PACKED_RED_CELLS)).toEqual(['O-']);
    expect(isDonorCompatible('O+', 'O-', 'packed_red_cells')).toBe(false);
  });

  it('allows all ABO/Rh donors for AB+ Packed Red Blood Cells', () => {
    expect(getCompatibleDonorGroups('AB+', REQUEST_COMPONENTS.PACKED_RED_CELLS)).toEqual([
      'AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-',
    ]);
  });

  it('enforces ABO-identical matching (with Rh- to Rh+) for Whole Blood', () => {
    // Critical safety rule: O donor whole blood contains anti-A/anti-B plasma and must NOT match A+ recipient
    expect(getCompatibleDonorGroups('A+', REQUEST_COMPONENTS.WHOLE_BLOOD)).toEqual(['A+', 'A-']);
    expect(isDonorCompatible('O-', 'A+', 'whole_blood')).toBe(false);
    expect(isDonorCompatible('O+', 'A+', 'whole_blood')).toBe(false);
    expect(isDonorCompatible('A-', 'A+', 'whole_blood')).toBe(true);
    expect(getCompatibleDonorGroups('O-', REQUEST_COMPONENTS.WHOLE_BLOOD)).toEqual(['O-']);
    expect(getCompatibleDonorGroups('AB+', REQUEST_COMPONENTS.WHOLE_BLOOD)).toEqual(['AB+', 'AB-']);
    expect(getCompatibleDonorGroups('AB-', REQUEST_COMPONENTS.WHOLE_BLOOD)).toEqual(['AB-']);
  });

  it('defaults unspecified component safely to whole_blood', () => {
    expect(getCompatibleDonorGroups('A+', undefined)).toEqual(['A+', 'A-']);
  });

  it('ranks exact blood-group matches ahead of cross-compatible donors even with lower score', () => {
    const candidates = [
      { id: 'd-o-neg', blood_group: 'O-', score: 99 },
      { id: 'd-o-pos', blood_group: 'O+', score: 95 },
      { id: 'd-a-pos', blood_group: 'A+', score: 80 },
      { id: 'd-b-pos', blood_group: 'B+', score: 100 }, // incompatible -> excluded
    ];

    const ranked = rankCompatibleDonors(candidates, 'A+', REQUEST_COMPONENTS.PACKED_RED_CELLS);
    expect(ranked.map((d) => d.id)).toEqual(['d-a-pos', 'd-o-neg', 'd-o-pos']);
  });
});
