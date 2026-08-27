/**
 * Calculate age from date of birth
 * @param {string|Date} dateOfBirth - Date of birth
 * @returns {number} Age in years
 */
export function calculateAge(dateOfBirth) {
  const today = new Date();
  const birthDate = new Date(dateOfBirth);
  
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  
  return age;
}

/**
 * Validate if a person is 18 or older
 * @param {string|Date} dateOfBirth - Date of birth
 * @returns {boolean} True if 18 or older
 */
export function isEligibleAge(dateOfBirth) {
  return calculateAge(dateOfBirth) >= 18;
}
