/**
 * Salbeau Beauty App — Product Display Name Sanitizer
 * 
 * Ensures customer-facing screens display clean, luxury cosmetic product names
 * without automatically generated sequential numbering (e.g. "Product 001", "Product 002", "#001").
 * Internal SKUs, IDs, and barcodes in database and Admin Panel remain completely untouched.
 */

export const cleanProductDisplayName = (name) => {
  if (!name || typeof name !== 'string') return '';
  const trimmed = name.trim();

  // Remove patterns like:
  // - "Lakmé Lipstick - Product 001" -> "Lakmé Lipstick"
  // - "Product 001: M.A.C Liquid Lip" -> "M.A.C Liquid Lip"
  // - "Kay Beauty Compact (Product 002)" -> "Kay Beauty Compact"
  // - "Maybelline Foundation #001" -> "Maybelline Foundation"
  // - "Product 003" -> "Product 003" (fallback if solely the name)
  let cleaned = trimmed
    // Remove parenthetical (Product 001) or [Product 001]
    .replace(/\s*[\(\[\{]\s*(?:Product|Prod|Item)?\s*#?0*\d{1,5}\s*[\)\]\}]/gi, '')
    // Remove separator + Product 001 at the end: " - Product 001", " | Product 002", " • Product 003"
    .replace(/\s*[\-_|•~:]\s*(?:Product|Prod|Item)?\s*#?0*\d{1,5}\s*$/gi, '')
    // Remove trailing "Product 001" or "#001"
    .replace(/\s+\b(?:Product|Prod)\s*#?0*\d{1,5}\b\s*$/gi, '')
    // Remove prefix "Product 001 - " or "Product 001: "
    .replace(/^(?:Product|Prod|Item)\s*#?0*\d{1,5}(?:\s*[:\-_|•]\s*|\s+)/gi, '')
    // Clean up multiple spaces
    .replace(/\s{2,}/g, ' ')
    .trim();

  // If the product was strictly named "Product 001" and stripping emptied it, keep trimmed original
  return cleaned.length > 0 ? cleaned : trimmed;
};

const GENERIC_SHADE_LABELS = new Set([
  'default',
  'default shade',
  'standard',
  'standard formulation',
  'n/a',
  'non-shade',
  'n/a (non-shade)',
  'default variant',
  'custom shade'
]);

const GENERIC_SHADE_RE = /^(?:variant|varient|shade|option|item)\s*#?\d*$/i;

const BEAUTY_HEX_PRESETS = [
  { name: 'Crimson Velvet', hex: '#B6231E' },
  { name: 'Ruby Red', hex: '#9B1B30' },
  { name: 'Classic Red', hex: '#C62828' },
  { name: 'Cherry Red', hex: '#B71C1C' },
  { name: 'Wine Berry', hex: '#6A1B4D' },
  { name: 'Plum Passion', hex: '#7B1FA2' },
  { name: 'Mauve Mist', hex: '#9E6B7B' },
  { name: 'Dusty Rose', hex: '#C48189' },
  { name: 'Rosewood', hex: '#A55B6B' },
  { name: 'Blush Pink', hex: '#E89EB8' },
  { name: 'Hot Pink', hex: '#D81B60' },
  { name: 'Coral Crush', hex: '#E86F68' },
  { name: 'Peach Nude', hex: '#E6A08A' },
  { name: 'Nude Beige', hex: '#D9B29C' },
  { name: 'Warm Sand', hex: '#D5B08B' },
  { name: 'Honey Glow', hex: '#C6976A' },
  { name: 'Caramel', hex: '#A86D48' },
  { name: 'Cinnamon Brown', hex: '#8D5534' },
  { name: 'Cocoa Mocha', hex: '#5D4037' },
  { name: 'Espresso', hex: '#3E2723' },
  { name: 'Porcelain Ivory', hex: '#F3DFCF' },
  { name: 'Natural Ivory', hex: '#EAD0BA' },
  { name: 'Golden Tan', hex: '#B98762' },
  { name: 'Jet Black', hex: '#1A1A1A' },
  { name: 'Champagne Gold', hex: '#E6C896' }
];

const getBeautyShadeNameFromHex = (hex) => {
  if (!hex || typeof hex !== 'string') return '';
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) clean = clean.split('').map(c => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  let best = '';
  let minDist = Infinity;
  for (const preset of BEAUTY_HEX_PRESETS) {
    const pHex = preset.hex.slice(1);
    const pr = parseInt(pHex.slice(0, 2), 16);
    const pg = parseInt(pHex.slice(2, 4), 16);
    const pb = parseInt(pHex.slice(4, 6), 16);
    const rMean = (r + pr) / 2;
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = Math.sqrt(
      (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db
    );
    if (dist < minDist) {
      minDist = dist;
      best = preset.name;
    }
  }
  return best;
};

/**
 * Resolves a human-readable shade/variant name, skipping generic placeholders
 * like "Variant 1", "Variant 2", "Shade 1", etc.
 */
export const resolveShadeDisplayName = (shade, fallbackIndex = 0) => {
  if (!shade) return '';
  if (typeof shade === 'string') {
    const s = shade.trim();
    if (!s || GENERIC_SHADE_LABELS.has(s.toLowerCase()) || GENERIC_SHADE_RE.test(s)) return '';
    return s;
  }
  if (typeof shade !== 'object') return '';

  const candidates = [
    shade.shadeName,
    shade.shade_name,
    shade.color_name,
    shade.shade,
    shade.variantName,
    shade.title,
    shade.name
  ];
  for (const raw of candidates) {
    const val = String(raw || '').trim();
    if (val && !GENERIC_SHADE_LABELS.has(val.toLowerCase()) && !GENERIC_SHADE_RE.test(val)) {
      return val;
    }
  }

  if (shade.attributes && typeof shade.attributes === 'object') {
    const attrVals = Object.values(shade.attributes).map(v => String(v || '').trim()).filter(Boolean);
    if (attrVals.length > 0) return attrVals.join(' / ');
  }

  const hex = shade.hexColor || shade.hex_color || shade.hex || '';
  const fromHex = getBeautyShadeNameFromHex(hex);
  if (fromHex) return fromHex;

  if (shade.code) return `Shade ${shade.code}`;
  if (fallbackIndex > 0) return `Shade ${fallbackIndex}`;
  return '';
};

export default cleanProductDisplayName;

