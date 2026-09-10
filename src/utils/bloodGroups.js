/**
 * Blood-group colors — muted 4-hue × 2-shade palette.
 * Used by the Badge component and the BloodCompatibility selector.
 * All shades are desaturated to read as "calm medical" rather than loud pills.
 *
 * Contract: consumer passes a blood group string (e.g. 'A+') and gets a
 * Tailwind class. The Badge component further pairs each bg with a text color.
 */

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// Backgrounds (muted medical palette)
export const BLOOD_GROUP_COLORS = {
  'A+':  'bg-red-100',     // A family — soft red
  'A-':  'bg-red-200',
  'B+':  'bg-sky-100',     // B family — soft blue
  'B-':  'bg-sky-200',
  'AB+': 'bg-violet-100',  // AB family — soft purple
  'AB-': 'bg-violet-200',
  'O+':  'bg-emerald-100', // O family — soft green
  'O-':  'bg-emerald-200',
};

// Matching text colors (slightly deeper for legibility)
export const BLOOD_GROUP_TEXT_COLORS = {
  'A+':  'text-red-800',
  'A-':  'text-red-900',
  'B+':  'text-sky-800',
  'B-':  'text-sky-900',
  'AB+': 'text-violet-800',
  'AB-': 'text-violet-900',
  'O+':  'text-emerald-800',
  'O-':  'text-emerald-900',
};

// Dark-mode text/bg pair (slightly different proportions for dark surfaces)
export const BLOOD_GROUP_COLORS_DARK = {
  'A+':  'dark:bg-red-950/40',
  'A-':  'dark:bg-red-950/60',
  'B+':  'dark:bg-sky-950/40',
  'B-':  'dark:bg-sky-950/60',
  'AB+': 'dark:bg-violet-950/40',
  'AB-': 'dark:bg-violet-950/60',
  'O+':  'dark:bg-emerald-950/40',
  'O-':  'dark:bg-emerald-950/60',
};

export const BLOOD_GROUP_TEXT_COLORS_DARK = {
  'A+':  'dark:text-red-300',
  'A-':  'dark:text-red-200',
  'B+':  'dark:text-sky-300',
  'B-':  'dark:text-sky-200',
  'AB+': 'dark:text-violet-300',
  'AB-': 'dark:text-violet-200',
  'O+':  'dark:text-emerald-300',
  'O-':  'dark:text-emerald-200',
};
