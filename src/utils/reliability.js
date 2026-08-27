/**
 * Centralized reliability tier calculation for LifeLink blood donors.
 *
 * Tiers:
 * - 0–65:   'New' (default badge)
 * - 66–85:  'Reliable' (info badge)
 * - 86–100: 'Highly Trusted' (success badge)
 */
export const getReliabilityBadge = (score) => {
  const numericScore = typeof score === 'number' ? score : 50;
  if (numericScore >= 86) {
    return { text: 'Highly Trusted', variant: 'success', score: numericScore };
  }
  if (numericScore >= 66) {
    return { text: 'Reliable', variant: 'info', score: numericScore };
  }
  return { text: 'New', variant: 'default', score: numericScore };
};
