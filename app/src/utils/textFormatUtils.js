/**
 * Formats entered text to UPPERCASE with proper single spacing.
 */
export function formatUppercaseWithSpace(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/^\s+/, '')
    .replace(/ {2,}/g, ' ')
    .toUpperCase();
}
