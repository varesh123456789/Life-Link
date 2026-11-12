/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: {
      sm: '640px',
      md: '768px',
      lg: '960px', // Adjusted to 960px so mobile browser "Desktop Mode" (standard 980px viewport) activates full desktop layout
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        // Legacy red scale (kept for backward compatibility)
        primary: {
          50:  '#fef2f2', 100: '#fee2e2', 200: '#fecaca', 300: '#fca5a5',
          400: '#f87171', 500: '#ef4444', 600: '#dc2626', 700: '#b91c1c',
          800: '#991b1b', 900: '#7f1d1d',
        },

        // Brand alias — follows the active theme via CSS variables
        brand: {
          DEFAULT: 'var(--color-primary)',
          hover:   'var(--color-primary-hover)',
          light:   'var(--color-primary-light)',
          text:    'var(--color-primary-text)',
        },

        // Surface scale
        surface: {
          canvas:    'var(--bg-canvas)',
          DEFAULT:   'var(--bg-surface)',
          secondary: 'var(--bg-surface-secondary)',
          tertiary:  'var(--bg-surface-tertiary)',
          hover:     'var(--bg-surface-hover)',
          elevated:  'var(--bg-surface-elevated)',
          sunken:    'var(--bg-surface-sunken)',
          navbar:    'var(--bg-navbar)',
        },

        // Border scale
        border: {
          subtle: 'var(--border-subtle)',
          medium: 'var(--border-medium)',
          strong: 'var(--border-strong)',
        },

        // Text scale
        text: {
          primary:   'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted:     'var(--text-muted)',
          inverse:   'var(--text-inverse)',
        },

        // Semantic status
        status: {
          success: 'var(--color-success)',
          warning: 'var(--color-warning)',
          danger:  'var(--color-danger)',
          info:    'var(--color-info)',
          purple:  'var(--color-purple)',
        },
        'status-bg': {
          success: 'var(--color-success-bg)',
          warning: 'var(--color-warning-bg)',
          danger:  'var(--color-danger-bg)',
          info:    'var(--color-info-bg)',
          purple:  'var(--color-purple-bg)',
        },
        'status-border': {
          success: 'var(--color-success-border)',
          warning: 'var(--color-warning-border)',
          danger:  'var(--color-danger-border)',
          info:    'var(--color-info-border)',
          purple:  'var(--color-purple-border)',
        },

        // Map polygon / pin colors
        map: {
          canvas:    'var(--map-canvas-bg)',
          state: {
            base:           'var(--map-state-base)',
            med:            'var(--map-state-med)',
            high:           'var(--map-state-high)',
            stroke:         'var(--map-state-stroke)',
            hover:          'var(--map-state-hover)',
            selected:       'var(--map-state-selected)',
            'selected-stroke': 'var(--map-state-selected-stroke)',
          },
          pin: {
            gov:     'var(--map-pin-gov)',
            charity: 'var(--map-pin-charity)',
            private: 'var(--map-pin-private)',
            general: 'var(--map-pin-general)',
          },
        },
      },

      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
        xl: 'var(--radius-xl)',
      },

      boxShadow: {
        // 3-step neutral elevation scale (no colored shadows)
        xs: '0 1px 2px 0 rgba(0, 0, 0, 0.04)',
        sm: 'var(--card-shadow)',
        md: 'var(--card-shadow-hover)',
        lg: 'var(--modal-shadow)',
      },

      transitionDuration: {
        fast: 'var(--motion-fast)',
        base: 'var(--motion-base)',
        slow: 'var(--motion-slow)',
      },

      transitionTimingFunction: {
        standard: 'var(--motion-ease)',
      },

      maxWidth: {
        content:       'var(--layout-content-max)',
        'content-fluid': 'min(100% - 2 * var(--layout-gutter), var(--layout-content-max))',
      },
    },
  },
  plugins: [],
};
