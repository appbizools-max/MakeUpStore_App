/**
 * MASTER EXCEL IMPORT/EXPORT TEMPLATE & REPORT GENERATOR
 * 
 * Provides:
 * 1. generateAndDownloadTemplate: Comprehensive 3-sheet Excel workbook:
 *    - Sheet 1: 'Product_Import' (Canonical 27 columns, bold headers, filters, frozen row, sample rows)
 *    - Sheet 2: 'Instructions' (Step-by-step rules on Parent_SKU grouping, barcodes, 4-tier pricing, zero-stock policy)
 *    - Sheet 3: 'Dropdown_Values' (Dynamic reference tables for Categories, Subcategories, Brands, Finishes, Skin Types, Coverage, Status)
 * 2. exportStagedProductsToExcel: Exports staged preparation records using the EXACT 27 canonical columns for 100% round-trip fidelity.
 * 3. downloadFailedRowsExcel: Exports invalid/failed rows with reason & suggested fix.
 * 4. downloadImportReportExcel: Full summary report with metrics and error logs.
 */

import * as XLSX from 'xlsx';
import { formatSizeWeight } from './sizeWeightUtils.js';
import { REQUIRED_HEADERS } from '../services/excelHeaderValidator.js';

export const CANONICAL_TEMPLATE_COLUMNS = [...REQUIRED_HEADERS];

/**
 * Generates and triggers browser download of the Master Excel Product Import Template (18 Strict Columns)
 * Sheet 1: 'Bulk Product Upload' (Strict 18 headers, sample rows)
 * Sheet 2: 'Field Guide' (Notes and guidance only, ignored by import)
 */
export const generateAndDownloadTemplate = (categories = [], brands = [], options = {}) => {
  const headers = [...REQUIRED_HEADERS, 'GST_AMOUNT', 'FINAL_MRP'];

  const sampleRows = [
    // Sample 1: FACES Compact Powder Variant 1 (Beige)
    [
      '8903380001297',                                                           // 1. BARCODE
      'Faces Canada',                                                            // 2. BRAND
      '',                                                                        // 3. IMAGE (Optional for variants)
      'FAC-COMP-HYD01',                                                          // 4. SKU_NUMBER (Parent Group Code)
      'FACES 3 IN 1 HYDRA MATTE COMPACT',                                        // 5. PRODUCT_NAME
      'Makeup',                                                                  // 6. CATEGORY
      'Compact',                                                                 // 7. SUBCATEGORY
      'Beige',                                                                   // 8. SHADE_NAME
      '#D4A373',                                                                 // 9. HEX & SWATCH
      '9 g',                                                                     // 10. SIZE_OR_WEIGHT
      485,                                                                       // 11. MRP (GST-Inclusive Final MRP)
      0,                                                                         // 12. GENERAL_DISCOUNT_%
      485,                                                                       // 13. GENERAL_USER_PRICE
      30,                                                                        // 14. SALON_DISCOUNT_%
      339.5,                                                                     // 15. SALON_PRICE
      35,                                                                        // 16. MAKEUP_ARTIST_DISCOUNT_%
      315.25,                                                                    // 17. MAKEUP_ARTIST_PRICE
      32,                                                                        // 18. BEAUTICIAN_DISCOUNT_%
      329.8,                                                                     // 19. BEAUTICIAN_PRICE
      18,                                                                        // 20. GST_%
      'TRUE',                                                                    // 21. PRODUCT_ACTIVE
      'ACTIVE',                                                                  // 22. STATUS
      73.98,                                                                     // 23. GST_AMOUNT (Included in MRP)
      485                                                                        // 24. FINAL_MRP (Already Includes GST)
    ],
    // Sample 2: FACES Compact Powder Variant 2 (Natural)
    [
      '8903380002204',                                                           // 1. BARCODE
      'Faces Canada',                                                            // 2. BRAND
      '',                                                                        // 3. IMAGE (Optional for variants)
      'FAC-COMP-HYD01',                                                          // 4. SKU_NUMBER (Shared Group Code)
      'FACES 3 IN 1 HYDRA MATTE COMPACT',                                        // 5. PRODUCT_NAME
      'Makeup',                                                                  // 6. CATEGORY
      'Compact',                                                                 // 7. SUBCATEGORY
      'Natural',                                                                 // 8. SHADE_NAME
      '#E8C39E',                                                                 // 9. HEX & SWATCH
      '9 g',                                                                     // 10. SIZE_OR_WEIGHT
      485,                                                                       // 11. MRP
      0,                                                                         // 12. GENERAL_DISCOUNT_%
      485,                                                                       // 13. GENERAL_USER_PRICE
      30,                                                                        // 14. SALON_DISCOUNT_%
      339.5,                                                                     // 15. SALON_PRICE
      35,                                                                        // 16. MAKEUP_ARTIST_DISCOUNT_%
      315.25,                                                                    // 17. MAKEUP_ARTIST_PRICE
      32,                                                                        // 18. BEAUTICIAN_DISCOUNT_%
      329.8,                                                                     // 19. BEAUTICIAN_PRICE
      18,                                                                        // 20. GST_%
      'TRUE',                                                                    // 21. PRODUCT_ACTIVE
      'ACTIVE'                                                                   // 22. STATUS
    ],
    // Sample 3: FACES Compact Powder Variant 3 (Tan)
    [
      '8903380002217',                                                           // 1. BARCODE
      'Faces Canada',                                                            // 2. BRAND
      '',                                                                        // 3. IMAGE (Optional for variants)
      'FAC-COMP-HYD01',                                                          // 4. SKU_NUMBER (Shared Group Code)
      'FACES 3 IN 1 HYDRA MATTE COMPACT',                                        // 5. PRODUCT_NAME
      'Makeup',                                                                  // 6. CATEGORY
      'Compact',                                                                 // 7. SUBCATEGORY
      'Tan',                                                                     // 8. SHADE_NAME
      '#A66B49',                                                                 // 9. HEX & SWATCH
      '9 g',                                                                     // 10. SIZE_OR_WEIGHT
      485,                                                                       // 11. MRP
      0,                                                                         // 12. GENERAL_DISCOUNT_%
      485,                                                                       // 13. GENERAL_USER_PRICE
      30,                                                                        // 14. SALON_DISCOUNT_%
      339.5,                                                                     // 15. SALON_PRICE
      35,                                                                        // 16. MAKEUP_ARTIST_DISCOUNT_%
      315.25,                                                                    // 17. MAKEUP_ARTIST_PRICE
      32,                                                                        // 18. BEAUTICIAN_DISCOUNT_%
      329.8,                                                                     // 19. BEAUTICIAN_PRICE
      18,                                                                        // 20. GST_%
      'TRUE',                                                                    // 21. PRODUCT_ACTIVE
      'ACTIVE'                                                                   // 22. STATUS
    ],
    // Sample 4: Parent-Child Variant Row 1 (Lakmé Liquid Lipstick - Shade 01 Red Carpet)
    [
      '8901030383811',                                                           // 1. BARCODE
      'Lakmé',                                                                   // 2. BRAND
      '',                                                                        // 3. IMAGE
      'LAK-LIP-MAT001',                                                          // 4. SKU_NUMBER
      'Lakmé Forever Matte Liquid Lip Colour',                                   // 5. PRODUCT_NAME
      'Makeup',                                                                  // 6. CATEGORY
      'Lips',                                                                    // 7. SUBCATEGORY
      '01 Red Carpet',                                                           // 8. SHADE_NAME
      '#C71585',                                                                 // 9. HEX & SWATCH
      '5.6 ml',                                                                  // 10. SIZE_OR_WEIGHT
      399,                                                                       // 11. MRP
      12.53,                                                                     // 12. GENERAL_DISCOUNT_%
      349,                                                                       // 13. GENERAL_USER_PRICE
      29.82,                                                                     // 14. SALON_DISCOUNT_%
      280,                                                                       // 15. SALON_PRICE
      34.84,                                                                     // 16. MAKEUP_ARTIST_DISCOUNT_%
      260,                                                                       // 17. MAKEUP_ARTIST_PRICE
      38.6,                                                                      // 18. BEAUTICIAN_DISCOUNT_%
      245,                                                                       // 19. BEAUTICIAN_PRICE
      18,                                                                        // 20. GST_%
      'TRUE',                                                                    // 21. PRODUCT_ACTIVE
      'ACTIVE'                                                                   // 22. STATUS
    ],
    // Sample 5: Standalone Single Product (Face Serum without shades)
    [
      '8901030492812',                                                           // 1. BARCODE
      "L'Oréal Paris",                                                           // 2. BRAND
      '',                                                                        // 3. IMAGE
      'LOR-REVIT-30ML',                                                          // 4. SKU_NUMBER
      "L'Oréal Paris Revitalift 1.5% Hyaluronic Acid Serum",                     // 5. PRODUCT_NAME
      'Skincare',                                                                // 6. CATEGORY
      'Face Serums',                                                             // 7. SUBCATEGORY
      '',                                                                        // 8. SHADE_NAME
      '',                                                                        // 9. HEX & SWATCH
      '30 ml',                                                                   // 10. SIZE_OR_WEIGHT
      999,                                                                       // 11. MRP
      10,                                                                        // 12. GENERAL_DISCOUNT_%
      899,                                                                       // 13. GENERAL_USER_PRICE
      27.93,                                                                     // 14. SALON_DISCOUNT_%
      720,                                                                       // 15. SALON_PRICE
      31.93,                                                                     // 16. MAKEUP_ARTIST_DISCOUNT_%
      680,                                                                       // 17. MAKEUP_ARTIST_PRICE
      35.94,                                                                     // 18. BEAUTICIAN_DISCOUNT_%
      640,                                                                       // 19. BEAUTICIAN_PRICE
      18,                                                                        // 20. GST_%
      'TRUE',                                                                    // 21. PRODUCT_ACTIVE
      'ACTIVE'                                                                   // 22. STATUS
    ]
  ];

  // ---------------------------------------------------------------------------
  // SHEET 1: Bulk Product Upload (Exact 21 Columns matching Bulk Entry Table)
  // ---------------------------------------------------------------------------
  const wsTemplateData = [headers, ...sampleRows];
  const wsTemplate = XLSX.utils.aoa_to_sheet(wsTemplateData);

  wsTemplate['!cols'] = [
    { wch: 18 }, // 1. BARCODE
    { wch: 20 }, // 2. BRAND
    { wch: 35 }, // 3. IMAGE
    { wch: 18 }, // 4. SKU_NUMBER
    { wch: 38 }, // 5. PRODUCT_NAME
    { wch: 16 }, // 6. CATEGORY
    { wch: 20 }, // 7. SUBCATEGORY
    { wch: 18 }, // 8. SHADE_NAME
    { wch: 16 }, // 9. HEX & SWATCH
    { wch: 16 }, // 10. SIZE_OR_WEIGHT
    { wch: 12 }, // 11. MRP
    { wch: 18 }, // 12. GENERAL_DISCOUNT_%
    { wch: 20 }, // 13. GENERAL_USER_PRICE
    { wch: 18 }, // 14. SALON_DISCOUNT_%
    { wch: 16 }, // 15. SALON_PRICE
    { wch: 24 }, // 16. MAKEUP_ARTIST_DISCOUNT_%
    { wch: 22 }, // 17. MAKEUP_ARTIST_PRICE
    { wch: 22 }, // 18. BEAUTICIAN_DISCOUNT_%
    { wch: 18 }, // 19. BEAUTICIAN_PRICE
    { wch: 12 }, // 20. GST_%
    { wch: 16 }, // 21. PRODUCT_ACTIVE
    { wch: 14 }  // 22. STATUS
  ];

  // Freeze top header row
  wsTemplate['!views'] = [{ state: 'frozen', ySplit: 1 }];
  wsTemplate['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };

  // Auto-filter across all 22 headers
  wsTemplate['!autofilter'] = { ref: `A1:V${sampleRows.length + 1}` };

  // ---------------------------------------------------------------------------
  // SHEET 2: Field Guide (Notes & Formatting Rules - Ignored during import)
  // ---------------------------------------------------------------------------
    const instructionsData = [
    ['SALBEAU MAKEUPSTORE — BULK PRODUCT IMPORT FIELD GUIDE'],
    ['NOTE: This sheet is a reference guide only and is completely ignored by the import engine.'],
    ['All product data must be placed in the "Bulk Product Upload" sheet.'],
    [''],
    ['22 FIXED REQUIRED COLUMNS REFERENCE (IN EXACT SEQUENCE):'],
    ['Column Header', 'Required?', 'Sample Value', 'Description & Rules'],
    ['BARCODE', 'Optional', '8901030383811', 'EAN-13, UPC, or custom barcode for scanner checkout. Format as text.'],
    ['BRAND', 'REQUIRED', 'Lakmé', 'Brand name matching your catalog (Brand placed before Image).'],
    ['IMAGE', 'Optional', 'Direct storage/CDN image URL', 'Direct HTTP/HTTPS link to product image. Image is optional (not mandatory for variants since shade names and HEX codes are already available).'],
    ['SKU_NUMBER', 'Optional', 'LAK-LIP-MAT001', 'Unique SKU code for the product or variant family. Auto-generated if blank.'],
    ['PRODUCT_NAME', 'REQUIRED', 'Lakmé Forever Matte Liquid Lip Colour', 'Full display name of the product.'],
    ['CATEGORY', 'REQUIRED', 'Makeup', 'Master product category (e.g. Makeup, Skincare, Hair Care).'],
    ['SUBCATEGORY', 'Optional', 'Lips', 'Subcategory under category (e.g. Lips, Eyes, Face).'],
    ['SHADE_NAME', 'Optional / Variant', '01 Red Carpet', 'Variant shade or color name (e.g. 01 Red Carpet, Passionate Pink, Ivory Beige).'],
    ['HEX & SWATCH', 'Optional / Variant', '#C71585', 'Hex color code (#RRGGBB) or shade name for swatch circle (e.g. #C71585, #DE98AB, #FFF1E6).'],
    ['SIZE_OR_WEIGHT', 'Optional', '5.6 ml', 'Size, weight, volume, or quantity (e.g. 5.6 ml, 30 ml, 50 g, 1 kg, 2 pcs, 5 pack).'],
    ['MRP', 'REQUIRED', '399', 'Maximum Retail Price in rupees (must be > 0).'],
    ['GENERAL_DISCOUNT_%', 'Optional', '10', 'Discount % for retail shoppers (leave blank if entering GENERAL_USER_PRICE directly).'],
    ['GENERAL_USER_PRICE', 'Optional', '349', 'Selling price for retail shoppers (auto-calculated if GENERAL_DISCOUNT_% is given).'],
    ['SALON_DISCOUNT_%', 'Optional', '30', 'Discount % for verified salon owners (leave blank if entering SALON_PRICE directly).'],
    ['SALON_PRICE', 'Optional', '280', 'Selling price for verified salon owners (auto-calculated if SALON_DISCOUNT_% is given).'],
    ['MAKEUP_ARTIST_DISCOUNT_%', 'Optional', '35', 'Discount % for verified makeup artists (leave blank if entering MAKEUP_ARTIST_PRICE directly).'],
    ['MAKEUP_ARTIST_PRICE', 'Optional', '260', 'Selling price for verified makeup artists (auto-calculated if MAKEUP_ARTIST_DISCOUNT_% is given).'],
    ['BEAUTICIAN_DISCOUNT_%', 'Optional', '32', 'Discount % for verified beauticians (leave blank if entering BEAUTICIAN_PRICE directly).'],
    ['BEAUTICIAN_PRICE', 'Optional', '245', 'Selling price for verified beauticians (auto-calculated if BEAUTICIAN_DISCOUNT_% is given).'],
    ['GST_%', 'Optional', '18', 'GST tax slab percentage (0, 5, 12, 18, or 28). Defaults to 18 if blank.'],
    ['PRODUCT_ACTIVE', 'Optional', 'TRUE', 'TRUE or FALSE. Controls product catalog visibility.'],
    ['STATUS', 'Optional', 'ACTIVE', 'ACTIVE, PUBLISHED, or DRAFT.']
  ];

  const wsInstructions = XLSX.utils.aoa_to_sheet(instructionsData);
  wsInstructions['!cols'] = [
    { wch: 24 },
    { wch: 14 },
    { wch: 28 },
    { wch: 80 }
  ];

  // ---------------------------------------------------------------------------
  // SHEET 3: Dropdown_Values (Dynamic Store Master Data Reference)
  // ---------------------------------------------------------------------------
  const safeCategories = Array.isArray(categories) ? categories : [];
  const safeBrands = Array.isArray(brands) ? brands : [];

  const liveCategories = safeCategories.length > 0
    ? safeCategories.map(c => c.name || c)
    : ['Makeup', 'Skincare', 'Hair Care', 'Fragrance', 'Bath & Body', 'Tools & Accessories'];

  const liveSubcategories = safeCategories.length > 0 && safeCategories.some(c => Array.isArray(c.subcategories))
    ? Array.from(new Set(safeCategories.flatMap(c => (c.subcategories || []).map(s => s.name || s))))
    : ['Lips', 'Eyes', 'Face', 'Nails', 'Face Serums', 'Moisturizers', 'Cleansers', 'Sunscreen', 'Shampoo', 'Conditioner'];

  const liveBrands = safeBrands.length > 0
    ? safeBrands.map(b => b.name || b)
    : ['Lakmé', 'L\'Oréal Paris', 'M.A.C', 'Maybelline New York', 'Colorbar', 'Sugar Cosmetics', 'Huda Beauty', 'Faces Canada', 'Kay Beauty', 'Nykaa'];

  const productTypes = [
    'Matte Lipstick', 'Liquid Lipstick', 'Lip Gloss', 'Lip Liner', 'Foundation',
    'Concealer', 'Compact Powder', 'Eyeliner', 'Mascara', 'Eyeshadow Palette',
    'Face Serum', 'Moisturizer', 'Sunscreen', 'Shampoo', 'Hair Oil', 'Nail Polish'
  ];

  const finishes = ['Matte', 'Glossy', 'Dewy', 'Satin', 'Shimmer', 'Metallic', 'Glitter', 'Natural'];
  const skinTypes = ['All Skin Types', 'Oily', 'Dry', 'Sensitive', 'Combination', 'Normal'];
  const coverages = ['Full Coverage', 'Medium Coverage', 'Sheer Coverage', 'Buildable Coverage', 'Light Coverage'];
  const activeOptions = ['TRUE', 'FALSE'];

  const maxRows = Math.max(
    liveCategories.length,
    liveSubcategories.length,
    liveBrands.length,
    productTypes.length,
    finishes.length,
    skinTypes.length,
    coverages.length,
    activeOptions.length
  );

  const dropdownHeader = [
    'Category',
    'Subcategory',
    'Brand',
    'Finish',
    'Skin_Type',
    'Coverage',
    'Active_Status'
  ];

  const dropdownMatrix = [dropdownHeader];
  for (let i = 0; i < maxRows; i++) {
    dropdownMatrix.push([
      liveCategories[i] || '',
      liveSubcategories[i] || '',
      liveBrands[i] || '',
      finishes[i] || '',
      skinTypes[i] || '',
      coverages[i] || '',
      activeOptions[i] || ''
    ]);
  }

  const wsDropdowns = XLSX.utils.aoa_to_sheet(dropdownMatrix);
  wsDropdowns['!cols'] = [
    { wch: 22 },
    { wch: 24 },
    { wch: 26 },
    { wch: 24 },
    { wch: 18 },
    { wch: 20 },
    { wch: 22 },
    { wch: 16 }
  ];

  // ---------------------------------------------------------------------------
  // Assemble Workbook: 'Bulk Product Upload' + 'Field Guide' (+ 'Dropdown_Values')
  // ---------------------------------------------------------------------------
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, wsTemplate, 'Bulk Product Upload');
  XLSX.utils.book_append_sheet(workbook, wsInstructions, 'Field Guide');
  XLSX.utils.book_append_sheet(workbook, wsDropdowns, 'Dropdown_Values');

  if (options && options.returnWorkbook) {
    return workbook;
  }

  // Trigger Download
  XLSX.writeFile(workbook, 'Salbeau_Product_Import_Template.xlsx');
  return workbook;
};

/**
 * Exports currently staged preparation records using the EXACT 18 required columns.
 * Guarantees 100% round-trip fidelity between Staging -> Export -> Re-import.
 */
export const exportStagedProductsToExcel = (stagedRows = [], options = {}) => {
  if (!stagedRows || stagedRows.length === 0) {
    throw new Error('No staged products available to export.');
  }

  const exportData = [];

  stagedRows.forEach(r => {
    // If staged product has nested shades/variants, export each variant as an independent row
    if (Array.isArray(r.shades) && r.shades.length > 0) {
      r.shades.forEach(s => {
        const numMrp = Number(s.mrp !== undefined && s.mrp !== '' ? s.mrp : (s.priceOverride || r.mrp || 0));
        const genP = s.generalPrice !== undefined && s.generalPrice !== ''
          ? Number(s.generalPrice)
          : (r.generalPrice !== undefined && r.generalPrice !== '' ? Number(r.generalPrice) : numMrp);
        const salonP = s.salonPrice !== undefined && s.salonPrice !== ''
          ? Number(s.salonPrice)
          : (r.salonPrice !== undefined && r.salonPrice !== '' ? Number(r.salonPrice) : Math.round(numMrp * 0.70));
        const artistP = s.artistPrice !== undefined && s.artistPrice !== ''
          ? Number(s.artistPrice)
          : (r.artistPrice !== undefined && r.artistPrice !== '' ? Number(r.artistPrice) : Math.round(numMrp * 0.65));
        const beauticianP = s.beauticianPrice !== undefined && s.beauticianPrice !== ''
          ? Number(s.beauticianPrice)
          : (r.beauticianPrice !== undefined && r.beauticianPrice !== '' ? Number(r.beauticianPrice) : Math.round(numMrp * 0.68));

        exportData.push({
          'BARCODE': String(s.barcode || s.variantBarcode || r.barcode || '').trim(),
          'BRAND': r.brand || r.brand_name || r.brandName || '',
          'IMAGE': s.image || s.imageUrl || (Array.isArray(s.images) && s.images[0]) || (Array.isArray(r.images) && r.images[0]) || r.image || '',
          'SKU_NUMBER': r.parentSku || r.sku || r.skuNumber || r.variantSku || '',
          'PRODUCT_NAME': r.name || r.productName || r.title || '',
          'CATEGORY': r.category || '',
          'SUBCATEGORY': r.subcategory || '',
          'SHADE_NAME': s.name || s.title || s.shade || s.color_name || '',
          'HEX & SWATCH': s.hexColor || s.hex_color || '',
          'SIZE_OR_WEIGHT': formatSizeWeight(s.size || s.size_value ? s : r),
          'MRP': numMrp,
          'GENERAL_DISCOUNT_%': numMrp > 0 && genP <= numMrp ? Math.round(((numMrp - genP) / numMrp) * 10000) / 100 : 0,
          'GENERAL_USER_PRICE': genP,
          'SALON_DISCOUNT_%': numMrp > 0 && salonP <= numMrp ? Math.round(((numMrp - salonP) / numMrp) * 10000) / 100 : 0,
          'SALON_PRICE': salonP,
          'MAKEUP_ARTIST_DISCOUNT_%': numMrp > 0 && artistP <= numMrp ? Math.round(((numMrp - artistP) / numMrp) * 10000) / 100 : 0,
          'MAKEUP_ARTIST_PRICE': artistP,
          'BEAUTICIAN_DISCOUNT_%': numMrp > 0 && beauticianP <= numMrp ? Math.round(((numMrp - beauticianP) / numMrp) * 10000) / 100 : 0,
          'BEAUTICIAN_PRICE': beauticianP,
          'PRODUCT_ACTIVE': (r.status !== 'draft' && r.productActive !== false) ? 'TRUE' : 'FALSE',
          'STATUS': (r.status || 'ACTIVE').toUpperCase()
        });
      });
    } else {
      // Standard single row or already-flat variant row
      const numMrp = Number(r.mrp || 0);
      const genP = r.generalPrice !== undefined && r.generalPrice !== null && r.generalPrice !== ''
        ? Number(r.generalPrice)
        : (r.generalDiscount ? Math.round(numMrp * (1 - Number(r.generalDiscount) / 100)) : numMrp);

      const salonP = r.salonPrice !== undefined && r.salonPrice !== null && r.salonPrice !== ''
        ? Number(r.salonPrice)
        : (r.salonDiscount ? Math.round(numMrp * (1 - Number(r.salonDiscount) / 100)) : Math.round(numMrp * 0.70));

      const artistP = r.artistPrice !== undefined && r.artistPrice !== null && r.artistPrice !== ''
        ? Number(r.artistPrice)
        : (r.artistDiscount ? Math.round(numMrp * (1 - Number(r.artistDiscount) / 100)) : Math.round(numMrp * 0.65));

      const beauticianP = r.beauticianPrice !== undefined && r.beauticianPrice !== null && r.beauticianPrice !== ''
        ? Number(r.beauticianPrice)
        : (r.beauticianDiscount ? Math.round(numMrp * (1 - Number(r.beauticianDiscount) / 100)) : Math.round(numMrp * 0.68));

      const firstImage = Array.isArray(r.images) && r.images.length > 0
        ? r.images[0]
        : (r.image || r.productImageUrl || '');

      exportData.push({
        'BARCODE': String(r.barcode || r.variantBarcode || '').trim(),
        'BRAND': r.brand || r.brand_name || '',
        'IMAGE': firstImage,
        'SKU_NUMBER': r.variantSku || r.parentSku || r.parent_sku || r.sku || '',
        'PRODUCT_NAME': r.name || r.productName || r.product_name || '',
        'CATEGORY': r.category || '',
        'SUBCATEGORY': r.subcategory || '',
        'SHADE_NAME': r.shade || r.variantName || r.shadeName || '',
        'HEX & SWATCH': r.hexColor || '',
        'SIZE_OR_WEIGHT': formatSizeWeight(r),
        'MRP': numMrp,
        'GENERAL_DISCOUNT_%': r.generalDiscount !== '' && r.generalDiscount !== undefined ? Number(r.generalDiscount) : (numMrp > 0 && genP <= numMrp ? Math.round(((numMrp - genP) / numMrp) * 10000) / 100 : 0),
        'GENERAL_USER_PRICE': genP,
        'SALON_DISCOUNT_%': r.salonDiscount !== '' && r.salonDiscount !== undefined ? Number(r.salonDiscount) : (numMrp > 0 && salonP <= numMrp ? Math.round(((numMrp - salonP) / numMrp) * 10000) / 100 : 0),
        'SALON_PRICE': salonP,
        'MAKEUP_ARTIST_DISCOUNT_%': r.artistDiscount !== '' && r.artistDiscount !== undefined ? Number(r.artistDiscount) : (numMrp > 0 && artistP <= numMrp ? Math.round(((numMrp - artistP) / numMrp) * 10000) / 100 : 0),
        'MAKEUP_ARTIST_PRICE': artistP,
        'BEAUTICIAN_DISCOUNT_%': r.beauticianDiscount !== '' && r.beauticianDiscount !== undefined ? Number(r.beauticianDiscount) : (numMrp > 0 && beauticianP <= numMrp ? Math.round(((numMrp - beauticianP) / numMrp) * 10000) / 100 : 0),
        'BEAUTICIAN_PRICE': beauticianP,
        'GST_%': r.gst !== '' && r.gst !== undefined ? Number(r.gst) : (r.gstPercent !== '' && r.gstPercent !== undefined ? Number(r.gstPercent) : 18),
        'GST_AMOUNT': r.gstAmount !== '' && r.gstAmount !== undefined ? Number(r.gstAmount) : Number((numMrp - (numMrp / (1 + (Number(r.gst ?? 18) / 100)))).toFixed(2)),
        'FINAL_MRP': r.finalMrp !== '' && r.finalMrp !== undefined ? Number(r.finalMrp) : numMrp,
        'PRODUCT_ACTIVE': (r.status !== 'draft' && r.productActive !== false) ? 'TRUE' : 'FALSE',
        'STATUS': (r.status || 'ACTIVE').toUpperCase()
      });
    }
  });

  const exportHeaders = [...REQUIRED_HEADERS, 'GST_AMOUNT', 'FINAL_MRP'];
  const worksheet = XLSX.utils.json_to_sheet(exportData, { header: exportHeaders });
  worksheet['!cols'] = [
    { wch: 18 }, // 1. BARCODE
    { wch: 20 }, // 2. BRAND
    { wch: 35 }, // 3. IMAGE
    { wch: 18 }, // 4. SKU_NUMBER
    { wch: 38 }, // 5. PRODUCT_NAME
    { wch: 16 }, // 6. CATEGORY
    { wch: 20 }, // 7. SUBCATEGORY
    { wch: 18 }, // 8. SHADE_NAME
    { wch: 16 }, // 9. HEX & SWATCH
    { wch: 16 }, // 10. SIZE_OR_WEIGHT
    { wch: 12 }, // 11. MRP
    { wch: 18 }, // 12. GENERAL_DISCOUNT_%
    { wch: 20 }, // 13. GENERAL_USER_PRICE
    { wch: 18 }, // 14. SALON_DISCOUNT_%
    { wch: 16 }, // 15. SALON_PRICE
    { wch: 24 }, // 16. MAKEUP_ARTIST_DISCOUNT_%
    { wch: 22 }, // 17. MAKEUP_ARTIST_PRICE
    { wch: 22 }, // 18. BEAUTICIAN_DISCOUNT_%
    { wch: 18 }, // 19. BEAUTICIAN_PRICE
    { wch: 12 }, // 20. GST_%
    { wch: 16 }, // 21. PRODUCT_ACTIVE
    { wch: 14 }  // 22. STATUS
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Bulk Product Upload');

  const filename = options.filename || `Salbeau_Staged_Products_${new Date().toISOString().slice(0, 10)}.xlsx`;
  if (options.returnWorkbook) {
    return workbook;
  }
  XLSX.writeFile(workbook, filename);
  return { success: true, count: exportData.length, filename };
};

/**
 * Downloads failed rows in Excel with specific error reason and suggested fix
 */
export const downloadFailedRowsExcel = (failedRows = [], originalFileName = 'import') => {
  if (!failedRows || failedRows.length === 0) return;

  const exportData = failedRows.map((r, i) => ({
    'Excel Row #': r._rowIndex || (i + 2),
    'Error Reason': (r._errors || [r._error]).filter(Boolean).join('; '),
    'Suggested Fix': (r._warnings || []).concat(r._suggestedFix ? [r._suggestedFix] : []).join('; ') || 'Check required fields & data types',
    'Barcode': r.barcode || r.variantBarcode || '',
    'Parent_SKU': r.parentSku || '',
    'Product_Name': r.productName || r.name || '',
    'Brand': r.brand || '',
    'Category': r.category || '',
    'Variant_SKU': r.variantSku || r.sku || '',
    'Variant_Name': r.variantName || r.shade || '',
    'MRP': r.mrp || 0,
    'General_User_Price': r.generalPrice || 0,
    'Salon_Price': r.salonPrice || 0
  }));

  const ws = XLSX.utils.json_to_sheet(exportData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Failed Rows');

  const base = (originalFileName || 'products').replace(/\.[^/.]+$/, '');
  XLSX.writeFile(wb, `${base}_failed_rows_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

/**
 * Downloads a comprehensive Import Report Excel file (Summary sheet + Failed Rows sheet)
 */
export const downloadImportReportExcel = (summary = {}, failedRows = []) => {
  const wb = XLSX.utils.book_new();

  const summaryData = [
    ['SALBEAU MAKEUPSTORE — BULK IMPORT EXECUTION AUDIT REPORT'],
    ['Generated At:', new Date().toLocaleString()],
    [''],
    ['METRIC', 'VALUE'],
    ['Total Rows Evaluated', summary.total || 0],
    ['Parent Products Created', summary.productsCreated || summary.created || 0],
    ['Parent Products Updated', summary.productsUpdated || summary.updated || 0],
    ['Child Variants Created', summary.variantsCreated || 0],
    ['Child Variants Updated', summary.variantsUpdated || 0],
    ['Rows Skipped', summary.skipped || 0],
    ['Rows Failed', summary.failed || (failedRows.length) || 0],
    ['Status', (summary.failed || 0) === 0 ? 'COMPLETED_SUCCESSFULLY' : 'COMPLETED_WITH_WARNINGS']
  ];

  const wsSummary = XLSX.utils.aoa_to_sheet(summaryData);
  wsSummary['!cols'] = [{ wch: 30 }, { wch: 25 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Execution Summary');

  if (failedRows && failedRows.length > 0) {
    const errorData = failedRows.map((r, i) => ({
      'Row #': r._rowIndex || (i + 2),
      'Product Name': r.productName || r.name || 'Untitled',
      'SKU': r.variantSku || r.sku || '',
      'Barcode': r.barcode || r.variantBarcode || '',
      'Error Description': (r._errors || [r._error]).filter(Boolean).join('; '),
      'Suggested Fix': (r._warnings || []).join('; ') || 'Correct invalid values and re-upload'
    }));
    const wsErrors = XLSX.utils.json_to_sheet(errorData);
    XLSX.utils.book_append_sheet(wb, wsErrors, 'Failed Rows Details');
  }

  XLSX.writeFile(wb, `Salbeau_Import_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
};
