export type DelegateCardVariant = 'male' | 'female';

const FEMALE_NAME_TOKENS = new Set([
  'ananya',
  'priya',
  'kavya',
  'sneha',
  'divya',
  'pooja',
  'shreya',
  'meera',
  'deepika',
  'lakshmi',
  'radha',
  'gayathri',
  'harshita',
  'nikita',
  'swathi',
  'bhavana',
  'nitya',
  'sahithi',
  'keerti',
  'varsha',
  'roshni',
  'tanvi',
  'ishita',
  'aditi',
  'nandini',
  'ms',
  'mrs',
  'miss',
  'smt',
]);

/** Resolve `'male'` or `'female'` collector pass artwork from `avatar_style` and name cues. */
export function resolveDelegateCardVariant(delegate: {
  avatar_style?: string | null;
  full_name?: string | null;
  public_bio?: string | null;
}): DelegateCardVariant {
  const style = (delegate.avatar_style ?? '').trim().toLowerCase();
  if (style === 'female' || style === 'f') return 'female';
  if (style === 'male' || style === 'm') return 'male';

  const haystack = `${delegate.full_name ?? ''} ${delegate.public_bio ?? ''}`
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ');
  const tokens = haystack.split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    if (FEMALE_NAME_TOKENS.has(tok)) return 'female';
  }
  if (/\bfemale\b/.test(haystack)) return 'female';
  return 'male';
}

export interface ParsedDelegateCardMeta {
  college: string;
  city: string;
  course: string;
  category: string;
}

/** Parse college, city, course/track, and category for the 2x2 collector card grid. */
export function parseDelegateCardFields(delegate: {
  institution?: string | null;
  public_bio?: string | null;
  registered_events?: Array<{ name?: string; category?: string } | string>;
}): ParsedDelegateCardMeta {
  const rawInst = (delegate.institution ?? '').trim();
  const commaIdx = rawInst.indexOf(',');
  const college = (commaIdx > -1 ? rawInst.slice(0, commaIdx) : rawInst).trim() || 'Kakatiya Medical College';
  const rawCity = commaIdx > -1 ? rawInst.slice(commaIdx + 1).trim() : '';
  const city = !rawCity
    ? 'Warangal, Telangana'
    : /^warangal$/i.test(rawCity)
    ? 'Warangal, Telangana'
    : rawCity;

  const bioParts = (delegate.public_bio ?? '')
    .split(/[•|]/g)
    .map((s) => s.trim())
    .filter(Boolean);

  const course = bioParts[0] || 'MBBS Delegate';
  const category =
    bioParts[1] ||
    (Array.isArray(delegate.registered_events) && delegate.registered_events.length > 0
      ? 'UG Delegate'
      : 'KRITI Delegate');

  return { college, city, course, category };
}
