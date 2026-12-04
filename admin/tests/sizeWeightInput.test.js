import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIZE_UNIT_GROUPS,
  ALL_STANDARD_UNITS,
  parseSizeWeight,
  formatSizeWeight
} from '../src/utils/sizeWeightUtils.js';
import { parseFlexibleExcelRows } from '../src/services/flexibleBulkImportService.js';
import { REQUIRED_HEADERS } from '../src/services/excelHeaderValidator.js';

test('SIZE_UNIT_GROUPS contains Weight, Volume, Length, Quantity, and Custom groups', () => {
  const groups = SIZE_UNIT_GROUPS.map(g => g.group);
  assert.deepEqual(groups, ['Weight', 'Volume', 'Length', 'Quantity', 'Custom']);
  for (const unit of ['mg', 'g', 'kg', 'ml', 'L', 'mm', 'cm', 'm', 'pcs', 'piece', 'pieces', 'pack', 'set', 'pair']) {
    assert.ok(ALL_STANDARD_UNITS.includes(unit), `Missing unit ${unit}`);
  }
});

test('parseSizeWeight parses standard, uppercase, compact, and custom unit strings', () => {
  assert.deepEqual(parseSizeWeight('5.6 ml'), {
    size_value: '5.6',
    size_unit: 'ml',
    custom_size_unit: '',
    size: '5.6 ml'
  });

  assert.deepEqual(parseSizeWeight('30g'), {
    size_value: '30',
    size_unit: 'g',
    custom_size_unit: '',
    size: '30 g'
  });

  assert.deepEqual(parseSizeWeight('100 ML'), {
    size_value: '100',
    size_unit: 'ml',
    custom_size_unit: '',
    size: '100 ml'
  });

  assert.deepEqual(parseSizeWeight('1 kg'), {
    size_value: '1',
    size_unit: 'kg',
    custom_size_unit: '',
    size: '1 kg'
  });

  assert.deepEqual(parseSizeWeight('2 pcs'), {
    size_value: '2',
    size_unit: 'pcs',
    custom_size_unit: '',
    size: '2 pcs'
  });

  assert.deepEqual(parseSizeWeight('12 bottle'), {
    size_value: '12',
    size_unit: 'custom',
    custom_size_unit: 'bottle',
    size: '12 bottle'
  });
});

test('formatSizeWeight never emits undefined, null, or duplicate units', () => {
  assert.equal(formatSizeWeight({ size_value: '', size_unit: '', custom_size_unit: '', size: '' }), '');
  assert.equal(formatSizeWeight({ size: 'undefined' }), '');
  assert.equal(formatSizeWeight({ size: 'null' }), '');
  assert.equal(formatSizeWeight({ size_value: '5.6', size_unit: 'ml' }), '5.6 ml');
  assert.equal(formatSizeWeight({ size_value: '12', size_unit: 'custom', custom_size_unit: 'bottle' }), '12 bottle');
});

test('parseFlexibleExcelRows populates structured size_value, size_unit, and custom_size_unit', () => {
  const rows = parseFlexibleExcelRows([
    { PRODUCT_NAME: 'Serum', SIZE_OR_WEIGHT: '100 ML' },
    { PRODUCT_NAME: 'Kit', SIZE_OR_WEIGHT: '12 bottle' },
    { PRODUCT_NAME: 'Cream', SIZE_OR_WEIGHT: '' }
  ]);
  assert.equal(rows[0].size_value, '100');
  assert.equal(rows[0].size_unit, 'ml');
  assert.equal(rows[0].size, '100 ml');

  assert.equal(rows[1].size_value, '12');
  assert.equal(rows[1].size_unit, 'custom');
  assert.equal(rows[1].custom_size_unit, 'bottle');
  assert.equal(rows[1].size, '12 bottle');

  assert.equal(rows[2].size_value, '');
  assert.equal(rows[2].size_unit, '');
  assert.equal(rows[2].size, '');
});

test('REQUIRED_HEADERS matches exact 22-column Bulk Product Entry table order & round-trip import', () => {
  assert.deepEqual([...REQUIRED_HEADERS], [
    'BARCODE',
    'BRAND',
    'IMAGE',
    'SKU_NUMBER',
    'PRODUCT_NAME',
    'CATEGORY',
    'SUBCATEGORY',
    'SHADE_NAME',
    'HEX & SWATCH',
    'SIZE_OR_WEIGHT',
    'MRP',
    'GENERAL_DISCOUNT_%',
    'GENERAL_USER_PRICE',
    'SALON_DISCOUNT_%',
    'SALON_PRICE',
    'MAKEUP_ARTIST_DISCOUNT_%',
    'MAKEUP_ARTIST_PRICE',
    'BEAUTICIAN_DISCOUNT_%',
    'BEAUTICIAN_PRICE',
    'GST_%',
    'PRODUCT_ACTIVE',
    'STATUS'
  ]);

  const parsed = parseFlexibleExcelRows([{
    BARCODE: '8901030383811',
    BRAND: 'Lakmé',
    IMAGE: 'https://cdn.example.com/lip.jpg',
    SKU_NUMBER: 'LAK-LIP-01',
    PRODUCT_NAME: 'Liquid Lip Colour',
    CATEGORY: 'Makeup',
    SUBCATEGORY: 'Lips',
    SHADE_NAME: '01 Red Carpet',
    'HEX & SWATCH': '#C71585',
    SIZE_OR_WEIGHT: '5.6 ml',
    MRP: 400,
    'GENERAL_DISCOUNT_%': 10,
    GENERAL_USER_PRICE: '',
    'SALON_DISCOUNT_%': '',
    SALON_PRICE: 280,
    'MAKEUP_ARTIST_DISCOUNT_%': 35,
    MAKEUP_ARTIST_PRICE: '',
    'BEAUTICIAN_DISCOUNT_%': '',
    BEAUTICIAN_PRICE: 240,
    PRODUCT_ACTIVE: 'TRUE',
    STATUS: 'ACTIVE'
  }]);

  assert.equal(parsed[0].parentSku, 'LAK-LIP-01');
  assert.equal(parsed[0].shade, '01 Red Carpet');
  assert.equal(parsed[0].hexColor, '#C71585');
  assert.deepEqual(parsed[0].images, ['https://cdn.example.com/lip.jpg']);
  assert.equal(parsed[0].size_value, '5.6');
  assert.equal(parsed[0].size_unit, 'ml');
  assert.equal(parsed[0].productActive, true);
  assert.equal(parsed[0].status, 'active');
  assert.equal(parsed[0].generalDiscount, 10);
  assert.equal(parsed[0].generalPrice, 360);
  assert.equal(parsed[0].salonPrice, 280);
  assert.equal(parsed[0].salonDiscount, 30);
  assert.equal(parsed[0].artistDiscount, 35);
  assert.equal(parsed[0].artistPrice, 260);
  assert.equal(parsed[0].beauticianPrice, 240);
  assert.equal(parsed[0].beauticianDiscount, 40);
});

test('parseFlexibleExcelRows supports both direct cost/price and % discount for all 4 roles', () => {
  const rows = parseFlexibleExcelRows([
    {
      PRODUCT_NAME: 'Lipstick',
      MRP: 1000,
      GENERAL_USER_PRICE: '10%',
      SALON_PRICE: 700,
      MAKEUP_ARTIST_PRICE: '35%',
      BEAUTICIAN_DISCOUNT: 25
    }
  ]);
  assert.equal(rows[0].generalDiscount, 10);
  assert.equal(rows[0].generalPrice, 900);
  assert.equal(rows[0].salonPrice, 700);
  assert.equal(rows[0].salonDiscount, 30);
  assert.equal(rows[0].artistDiscount, 35);
  assert.equal(rows[0].artistPrice, 650);
  assert.equal(rows[0].beauticianDiscount, 25);
  assert.equal(rows[0].beauticianPrice, 750);
});
