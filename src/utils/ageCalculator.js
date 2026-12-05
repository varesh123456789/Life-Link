function parseIsoDateLocal(dateOfBirth) {
  if (dateOfBirth instanceof Date) {
    if (Number.isNaN(dateOfBirth.getTime())) return null;
    return dateOfBirth;
  }
  if (typeof dateOfBirth !== 'string') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateOfBirth.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  return parsed;
}

/**
 * Calculate age from date of birth
 * @param {string|Date} dateOfBirth - Date of birth
 * @returns {number} Age in years
 */
export function calculateAge(dateOfBirth) {
  const today = new Date();
  const birthDate = parseIsoDateLocal(dateOfBirth) || new Date(dateOfBirth);
  if (Number.isNaN(birthDate.getTime())) return NaN;

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();

  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }

  return age;
}

/**
 * Validate a date of birth string for realistic birth year and age bounds.
 * @param {string} dateStr - ISO YYYY-MM-DD string
 * @param {{ minYear?: number, minAge?: number, maxAge?: number }} [options]
 * @returns {{ valid: boolean, error?: string }}
 */
export function validateDateOfBirth(
  dateStr,
  { minYear = 1920, minAge = 18, maxAge = 100 } = {}
) {
  if (!dateStr || typeof dateStr !== 'string') {
    return { valid: false, error: 'Date of birth is required' };
  }

  const parsed = parseIsoDateLocal(dateStr);
  if (!parsed) {
    return { valid: false, error: 'Please enter a valid date of birth (YYYY-MM-DD)' };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (parsed > today) {
    return { valid: false, error: 'Date of birth cannot be in the future' };
  }

  const year = parsed.getFullYear();
  if (year < minYear || year > today.getFullYear()) {
    return { valid: false, error: `Please enter a valid birth year (${minYear}–${today.getFullYear()})` };
  }

  const age = calculateAge(parsed);
  if (age > maxAge) {
    return { valid: false, error: `Please enter a valid birth year (age cannot exceed ${maxAge} years)` };
  }
  if (age < minAge) {
    return { valid: false, error: `You must be at least ${minAge} years old` };
  }

  return { valid: true };
}

/**
 * Return HTML date input min/max bounds for eligible adult donors.
 * @param {{ minYear?: number, minAge?: number }} [options]
 * @returns {{ min: string, max: string }}
 */
export function getDobInputBounds({ minYear = 1920, minAge = 18 } = {}) {
  const today = new Date();
  const maxDate = new Date(today.getFullYear() - minAge, today.getMonth(), today.getDate());
  const yyyy = String(maxDate.getFullYear()).padStart(4, '0');
  const mm = String(maxDate.getMonth() + 1).padStart(2, '0');
  const dd = String(maxDate.getDate()).padStart(2, '0');
  return {
    min: `${String(minYear).padStart(4, '0')}-01-01`,
    max: `${yyyy}-${mm}-${dd}`,
  };
}

/**
 * Validate if a person is 18 or older
 * @param {string|Date} dateOfBirth - Date of birth
 * @returns {boolean} True if 18 or older
 */
export function isEligibleAge(dateOfBirth) {
  return calculateAge(dateOfBirth) >= 18;
}
