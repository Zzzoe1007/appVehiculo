export const colors = {
  // Backgrounds
  bg: '#F0F4FF',
  card: '#FFFFFF',
  cardAlt: '#F8FAFF',

  // Brand
  primary: '#1A56DB',
  primaryDark: '#1239A3',
  primaryLight: '#EBF2FF',
  accent: '#06B6D4',

  // States
  danger: '#DC2626',
  dangerLight: '#FEF2F2',
  success: '#059669',
  successLight: '#ECFDF5',
  warn: '#D97706',
  warnLight: '#FFFBEB',

  // Text
  text: '#111827',
  textSecondary: '#374151',
  muted: '#6B7280',
  subtle: '#9CA3AF',

  // UI
  border: '#E5E7EB',
  borderFocus: '#1A56DB',
  divider: '#F3F4F6',

  // Header
  headerBg: '#1239A3',
  headerText: '#FFFFFF',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 100,
};

export const shadow = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  md: {
    shadowColor: '#1A56DB',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.10,
    shadowRadius: 8,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
};

export const typography = {
  hero: { fontSize: 32, fontWeight: '800', letterSpacing: -0.5 },
  h1: { fontSize: 24, fontWeight: '700' },
  h2: { fontSize: 20, fontWeight: '700' },
  h3: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, fontWeight: '400' },
  label: { fontSize: 13, fontWeight: '500' },
  caption: { fontSize: 12, fontWeight: '400' },
  small: { fontSize: 11, fontWeight: '400' },
};
