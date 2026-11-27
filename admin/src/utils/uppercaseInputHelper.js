/**
 * Formats entered text to UPPERCASE with proper single spacing.
 * Preserves a single trailing space while typing so multi-word entry feels natural,
 * strips leading spaces, and collapses consecutive spaces into a single space.
 */
export function formatUppercaseWithSpace(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return str
    .replace(/^\s+/, '')
    .replace(/ {2,}/g, ' ')
    .toUpperCase();
}

const EXCLUDED_INPUT_TYPES = new Set([
  'email',
  'password',
  'url',
  'number',
  'date',
  'datetime-local',
  'time',
  'month',
  'week',
  'color',
  'file',
  'hidden',
  'range',
  'checkbox',
  'radio',
  'submit',
  'button',
  'reset'
]);

export function shouldAutoUppercaseElement(el) {
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') return false;
  if (el.disabled || el.readOnly) return false;
  if (el.dataset && el.dataset.noUppercase === 'true') return false;

  if (tag === 'INPUT') {
    const type = String(el.type || 'text').toLowerCase();
    if (EXCLUDED_INPUT_TYPES.has(type)) return false;
  }

  const val = String(el.value || '');
  // Never corrupt pasted or typed URLs
  if (/^https?:\/\//i.test(val.trim())) return false;

  return true;
}

let isInstalled = false;

export function installGlobalUppercaseInputHandler() {
  if (isInstalled || typeof document === 'undefined') return;
  isInstalled = true;

  document.addEventListener(
    'input',
    (event) => {
      const el = event.target;
      if (!shouldAutoUppercaseElement(el)) return;

      const original = el.value;
      const formatted = formatUppercaseWithSpace(original);
      if (original === formatted) return;

      const start = el.selectionStart;
      const end = el.selectionEnd;
      const lenDiff = original.length - formatted.length;

      el.value = formatted;

      if (typeof start === 'number' && typeof end === 'number') {
        const nextStart = Math.max(0, start - lenDiff);
        const nextEnd = Math.max(0, end - lenDiff);
        try {
          el.setSelectionRange(nextStart, nextEnd);
        } catch (_) {}
      }
    },
    true
  );
}
