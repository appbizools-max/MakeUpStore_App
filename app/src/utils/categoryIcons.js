/**
 * categoryIcons.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Single source of truth for beauty category & subcategory FontAwesome 5 icons.
 * Used by HomeScreen (horizontal Shop by Category strip) and CategoryScreen (catalog grid).
 *
 * Icon library: FontAwesome5 from @expo/vector-icons
 * All icon names verified against the FA5 Free glyph map bundled with Expo SDK 51.
 *
 * Mapped to eliminate awkward/mismatched icons:
 *   - 'Hair Care' uses 'cut' (hair shears) instead of 'leaf'
 *   - 'Men's Grooming' uses 'user-tie' (gentleman) instead of 'male' (restroom stick figure)
 *   - 'Beauty Tools & Accessories' uses 'brush' instead of 'tools' (mechanical wrench/hammer)
 *   - 'Fragrance' uses 'air-freshener' (perfume bottle shape) instead of 'spray-can' (graffiti can)
 *   - 'Hair Styling Tools' uses 'wind' (airflow / heat styling) instead of 'magic' (wand)
 *   - 'Professional Salon Products' uses 'crown' (master royal tier) instead of 'award' (medal)
 *   - 'Nail Care' uses 'hand-sparkles' (manicure) instead of 'gem'
 *   - 'Personal Care' uses 'soap' instead of 'pump-soap'
 * ─────────────────────────────────────────────────────────────────────────────
 */

// ─────────────────────────────────────────────────────────────────────────────
// MAIN CATEGORY MAP
// ─────────────────────────────────────────────────────────────────────────────
export const CATEGORY_FA5_MAP = {
  // ── Makeup / Colour Cosmetics ─────────────────────────────────────────────
  'makeup':                             { icon: 'brush',         color: '#C2477A', bg: 'transparent' },
  'colour cosmetics':                   { icon: 'brush',         color: '#C2477A', bg: 'transparent' },
  'color cosmetics':                    { icon: 'brush',         color: '#C2477A', bg: 'transparent' },
  'cosmetics':                          { icon: 'brush',         color: '#C2477A', bg: 'transparent' },
  'face makeup':                        { icon: 'brush',         color: '#C2477A', bg: 'transparent' },

  // ── Skincare / Facial Care ────────────────────────────────────────────────
  'skincare':                           { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'skin care':                          { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'skin':                               { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'face care':                          { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'facial':                             { icon: 'spa',           color: '#059669', bg: 'transparent' },

  // ── Hair Care ─────────────────────────────────────────────────────────────
  'hair care':                          { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },
  'haircare':                           { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },
  'hair':                               { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },

  // ── Hair Styling / Styling Tools ──────────────────────────────────────────
  'hair styling':                       { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'hair styling tools':                 { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'hair styling & tools':               { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'styling':                            { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'styling tools':                      { icon: 'wind',          color: '#9333EA', bg: 'transparent' },

  // ── Bath & Body ───────────────────────────────────────────────────────────
  'bath & body':                        { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'bath and body':                      { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'bath body':                          { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'bath':                               { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'body care':                          { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'body':                               { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'bodycare':                           { icon: 'bath',          color: '#0D9488', bg: 'transparent' },

  // ── Fragrance / Perfume ───────────────────────────────────────────────────
  'fragrance':                          { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'fragrances':                         { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'perfume':                            { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'perfumes':                           { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'deodorant':                          { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'cologne':                            { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },

  // ── Men's Grooming ────────────────────────────────────────────────────────
  "men's grooming":                     { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'mens grooming':                      { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'men grooming':                       { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'grooming':                           { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'shaving':                            { icon: 'user-tie',      color: '#334155', bg: 'transparent' },

  // ── Nail Care ─────────────────────────────────────────────────────────────
  'nail care':                          { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nails':                              { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail':                               { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail color':                         { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail polish':                        { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },

  // ── Professional Salon Products ───────────────────────────────────────────
  'salon':                              { icon: 'crown',         color: '#6D28D9', bg: 'transparent' },
  'salon products':                     { icon: 'crown',         color: '#6D28D9', bg: 'transparent' },
  'professional salon products':        { icon: 'crown',         color: '#6D28D9', bg: 'transparent' },
  'professional':                       { icon: 'crown',         color: '#6D28D9', bg: 'transparent' },

  // ── Beauty Tools / Brushes / Accessories ─────────────────────────────────
  'beauty tools':                       { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'beauty tools & accessories':         { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'tools':                              { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'brushes':                            { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'accessories':                        { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'beauty accessories':                 { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'brush':                              { icon: 'brush',         color: '#BE185D', bg: 'transparent' },

  // ── Personal Care & Hygiene ───────────────────────────────────────────────
  'personal care':                      { icon: 'soap',          color: '#10B981', bg: 'transparent' },
  'personal care & hygiene':            { icon: 'soap',          color: '#10B981', bg: 'transparent' },
  'hygiene':                            { icon: 'soap',          color: '#10B981', bg: 'transparent' },
  'oral care':                          { icon: 'soap',          color: '#10B981', bg: 'transparent' },
  'hand care':                          { icon: 'soap',          color: '#10B981', bg: 'transparent' },

  // ── Beauty Kits / Gift Sets / Combos ─────────────────────────────────────
  'gift sets':                          { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },
  'gift set':                           { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },
  'gifts':                              { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },
  'beauty kits':                        { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },
  'beauty kits & combos':               { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },
  'kits':                               { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },
  'combos':                             { icon: 'gifts',         color: '#DB2777', bg: 'transparent' },

  // ── Eyes / Eye Makeup ─────────────────────────────────────────────────────
  'eyes':                               { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eye':                                { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eye makeup':                         { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eye care':                           { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eyeliner':                           { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eyeshadow':                          { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'mascara':                            { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'kajal':                              { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'kohl':                               { icon: 'eye',           color: '#475569', bg: 'transparent' },

  // ── Lips / Lip Makeup ─────────────────────────────────────────────────────
  'lips':                               { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lip':                                { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lip care':                           { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lipstick':                           { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lip gloss':                          { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lip liner':                          { icon: 'heart',         color: '#E11D48', bg: 'transparent' },

  // ── Foundation / Complexion ───────────────────────────────────────────────
  'foundation':                         { icon: 'tint',          color: '#D97706', bg: 'transparent' },
  'complexion':                         { icon: 'tint',          color: '#D97706', bg: 'transparent' },
  'concealer':                          { icon: 'tint',          color: '#D97706', bg: 'transparent' },
  'bb cream':                           { icon: 'tint',          color: '#D97706', bg: 'transparent' },
  'cc cream':                           { icon: 'tint',          color: '#D97706', bg: 'transparent' },

  // ── Serum / Treatments ────────────────────────────────────────────────────
  'serum':                              { icon: 'flask',         color: '#0284C7', bg: 'transparent' },
  'treatment':                          { icon: 'flask',         color: '#0284C7', bg: 'transparent' },
  'treatments':                         { icon: 'flask',         color: '#0284C7', bg: 'transparent' },
  'actives':                            { icon: 'flask',         color: '#0284C7', bg: 'transparent' },

  // ── Sun Care / SPF ────────────────────────────────────────────────────────
  'sun care':                           { icon: 'sun',           color: '#EA580C', bg: 'transparent' },
  'suncare':                            { icon: 'sun',           color: '#EA580C', bg: 'transparent' },
  'sunscreen':                          { icon: 'sun',           color: '#EA580C', bg: 'transparent' },
  'spf':                                { icon: 'sun',           color: '#EA580C', bg: 'transparent' },

  // ── Moisturiser / Cream ───────────────────────────────────────────────────
  'moisturiser':                        { icon: 'tint',          color: '#059669', bg: 'transparent' },
  'moisturizer':                        { icon: 'tint',          color: '#059669', bg: 'transparent' },
  'cream':                              { icon: 'tint',          color: '#059669', bg: 'transparent' },
  'lotion':                             { icon: 'tint',          color: '#059669', bg: 'transparent' },

  // ── Blush / Cheeks ────────────────────────────────────────────────────────
  'blush':                              { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'cheeks':                             { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'bronzer':                            { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'highlighter':                        { icon: 'palette',       color: '#E11D48', bg: 'transparent' },

  // ── Organic / Natural / Wellness ──────────────────────────────────────────
  'organic':                            { icon: 'seedling',      color: '#16A34A', bg: 'transparent' },
  'natural':                            { icon: 'seedling',      color: '#16A34A', bg: 'transparent' },
  'herbal':                             { icon: 'seedling',      color: '#16A34A', bg: 'transparent' },
  'wellness':                           { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'health':                             { icon: 'spa',           color: '#059669', bg: 'transparent' },
};

// Default fallback when no key matches: a clean, elegant cosmetics brush
const DEFAULT_ICON = { icon: 'brush', color: '#C2477A', bg: 'transparent' };

/**
 * Returns FontAwesome5 icon config for a given category name.
 * Tries exact match → partial match → default.
 *
 * @param {string} categoryName
 * @returns {{ icon: string, color: string, bg: string }}
 */
export const getCategoryFA5Icon = (categoryName) => {
  const key = (categoryName || '').toLowerCase().trim();

  // 1. Exact match
  if (CATEGORY_FA5_MAP[key]) return { ...CATEGORY_FA5_MAP[key], bg: 'transparent' };

  // 2. Partial match: map key contained in category name, or vice versa
  for (const [mapKey, cfg] of Object.entries(CATEGORY_FA5_MAP)) {
    if (key.includes(mapKey) || mapKey.includes(key)) return { ...cfg, bg: 'transparent' };
  }

  // 3. Default
  return { ...DEFAULT_ICON, bg: 'transparent' };
};

// ─────────────────────────────────────────────────────────────────────────────
// SUBCATEGORY ICON MAP
// ─────────────────────────────────────────────────────────────────────────────
export const SUBCATEGORY_FA5_ICONS = {
  // Skincare subcategories
  'face wash':                          { icon: 'soap',          color: '#059669', bg: 'transparent' },
  'cleanser':                           { icon: 'soap',          color: '#059669', bg: 'transparent' },
  'toner':                              { icon: 'tint',          color: '#059669', bg: 'transparent' },
  'moisturiser':                        { icon: 'tint',          color: '#059669', bg: 'transparent' },
  'moisturizer':                        { icon: 'tint',          color: '#059669', bg: 'transparent' },
  'serum':                              { icon: 'flask',         color: '#0284C7', bg: 'transparent' },
  'eye cream':                          { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'sunscreen':                          { icon: 'sun',           color: '#EA580C', bg: 'transparent' },
  'spf':                                { icon: 'sun',           color: '#EA580C', bg: 'transparent' },
  'sheet mask':                         { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'face mask':                          { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'exfoliator':                         { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'scrub':                              { icon: 'spa',           color: '#059669', bg: 'transparent' },

  // Makeup subcategories (Nykaa Style Icons)
  'foundation':                         { icon: 'tint',          color: '#D97706', bg: 'transparent' },
  'concealer':                          { icon: 'tint',          color: '#D97706', bg: 'transparent' },
  'compact':                            { icon: 'palette',       color: '#D97706', bg: 'transparent' },
  'compact powder':                     { icon: 'palette',       color: '#D97706', bg: 'transparent' },
  'primer':                             { icon: 'tint',          color: '#C2477A', bg: 'transparent' },
  'blush':                              { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'blush & highlighter':                { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'bronzer':                            { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'highlighter':                        { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'contour':                            { icon: 'palette',       color: '#E11D48', bg: 'transparent' },
  'setting powder':                     { icon: 'brush',         color: '#C2477A', bg: 'transparent' },
  'setting spray':                      { icon: 'air-freshener', color: '#C2477A', bg: 'transparent' },
  'lipstick':                           { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lip gloss':                          { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'lip liner':                          { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'liquid lipstick':                    { icon: 'heart',         color: '#E11D48', bg: 'transparent' },
  'eyeliner':                           { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eyeliner & kajal':                   { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eyeshadow':                          { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'mascara':                            { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'kajal':                              { icon: 'eye',           color: '#475569', bg: 'transparent' },
  'eyebrow':                            { icon: 'eye',           color: '#475569', bg: 'transparent' },

  // Hair subcategories (Nykaa Style Icons)
  'spray':                              { icon: 'air-freshener', color: '#9333EA', bg: 'transparent' },
  'hair spray':                         { icon: 'air-freshener', color: '#9333EA', bg: 'transparent' },
  'dry shampoo':                        { icon: 'air-freshener', color: '#7C3AED', bg: 'transparent' },
  'colour':                             { icon: 'palette',       color: '#9333EA', bg: 'transparent' },
  'hair colour':                        { icon: 'palette',       color: '#9333EA', bg: 'transparent' },
  'hair color':                         { icon: 'palette',       color: '#9333EA', bg: 'transparent' },
  'combos':                             { icon: 'gifts',         color: '#7C3AED', bg: 'transparent' },
  'hair combos':                        { icon: 'gifts',         color: '#7C3AED', bg: 'transparent' },
  'gels & waxes':                       { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'styling gel':                        { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'brushes & combs':                    { icon: 'brush',         color: '#7C3AED', bg: 'transparent' },
  'hair fibers':                        { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },
  'kids shampoo & conditioner':         { icon: 'soap',          color: '#0D9488', bg: 'transparent' },
  'postpartum haircare':                { icon: 'spa',           color: '#059669', bg: 'transparent' },
  'shampoo':                            { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },
  'conditioner':                        { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },
  'hair mask':                          { icon: 'cut',           color: '#7C3AED', bg: 'transparent' },
  'hair oil':                           { icon: 'tint',          color: '#7C3AED', bg: 'transparent' },
  'hair serum':                         { icon: 'flask',         color: '#7C3AED', bg: 'transparent' },
  'hair dryer':                         { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'straightener':                       { icon: 'wind',          color: '#9333EA', bg: 'transparent' },
  'curler':                             { icon: 'wind',          color: '#9333EA', bg: 'transparent' },

  // Bath & Body subcategories
  'body wash':                          { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'shower gel':                         { icon: 'bath',          color: '#0D9488', bg: 'transparent' },
  'body lotion':                        { icon: 'tint',          color: '#0D9488', bg: 'transparent' },
  'body butter':                        { icon: 'tint',          color: '#0D9488', bg: 'transparent' },
  'body scrub':                         { icon: 'soap',          color: '#0D9488', bg: 'transparent' },
  'hand cream':                         { icon: 'soap',          color: '#0D9488', bg: 'transparent' },
  'foot care':                          { icon: 'soap',          color: '#0D9488', bg: 'transparent' },

  // Fragrance subcategories (Nykaa Style Icons)
  'luxury scents':                      { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'for men':                            { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'for women':                          { icon: 'air-freshener', color: '#DB2777', bg: 'transparent' },
  'niche scents':                       { icon: 'crown',         color: '#6D28D9', bg: 'transparent' },
  'floral & fruity':                    { icon: 'spa',           color: '#E11D48', bg: 'transparent' },
  'eau de parfum':                      { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'eau de toilette':                    { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'body mist':                          { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'roll on':                            { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'attar':                              { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'roll on':                            { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },
  'attar':                              { icon: 'air-freshener', color: '#C026D3', bg: 'transparent' },

  // Nail subcategories
  'nail polish':                        { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail paint':                         { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail remover':                       { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail care':                          { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },
  'nail art':                           { icon: 'hand-sparkles', color: '#E11D48', bg: 'transparent' },

  // Men's grooming subcategories
  'face wash for men':                  { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'shaving cream':                      { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'after shave':                        { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'beard oil':                          { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'beard care':                         { icon: 'user-tie',      color: '#334155', bg: 'transparent' },
  'men moisturizer':                    { icon: 'user-tie',      color: '#334155', bg: 'transparent' },

  // Beauty Tools subcategories
  'makeup brush':                       { icon: 'brush',         color: '#BE185D', bg: 'transparent' },
  'sponge':                             { icon: 'heart',         color: '#BE185D', bg: 'transparent' },
  'beauty blender':                     { icon: 'heart',         color: '#BE185D', bg: 'transparent' },
  'mirror':                             { icon: 'eye',           color: '#BE185D', bg: 'transparent' },
  'tweezer':                            { icon: 'cut',           color: '#475569', bg: 'transparent' },
  'eyelash curler':                     { icon: 'eye',           color: '#BE185D', bg: 'transparent' },
};

/**
 * Returns FontAwesome5 icon config for a subcategory name.
 * Falls back to getCategoryFA5Icon if no subcategory-specific match.
 *
 * @param {string} subcategoryName
 * @param {string} [parentCategoryName]
 * @returns {{ icon: string, color: string, bg: string }}
 */
export const getSubcategoryFA5Icon = (subcategoryName, parentCategoryName) => {
  const key = (subcategoryName || '').toLowerCase().trim();

  if (SUBCATEGORY_FA5_ICONS[key]) return { ...SUBCATEGORY_FA5_ICONS[key], bg: 'transparent' };

  // Partial match within subcategory map
  for (const [mapKey, cfg] of Object.entries(SUBCATEGORY_FA5_ICONS)) {
    if (key.includes(mapKey) || mapKey.includes(key)) return { ...cfg, bg: 'transparent' };
  }

  // Fall through to main category map using parent name
  if (parentCategoryName) return getCategoryFA5Icon(parentCategoryName);

  return { ...DEFAULT_ICON, bg: 'transparent' };
};

// Re-export getSafeImageSource for components importing image helpers
export { getSafeImageSource } from './imageUtils.js';
