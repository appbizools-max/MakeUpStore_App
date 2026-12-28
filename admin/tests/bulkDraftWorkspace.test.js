import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  saveDraftLocally,
  loadDraftSession,
  listDraftSessions,
  renameDraftSession,
  duplicateDraftSession,
  deleteDraftSession,
  getMissingFieldsForRow,
  computeDraftRowStatus
} from '../src/services/bulkDraftPersistenceService.js';
import {
  parseFlexibleExcelRows,
  splitRowsForPublish,
  executeBatchedBulkImport
} from '../src/services/flexibleBulkImportService.js';

describe('Bulk Product Entry Auto-Save Draft Workspace & 10k Scale Suite', () => {
  it('1. Flexible Excel Upload: accepts incomplete rows without SKU, Image, Category, or Price', () => {
    const rawExcel = [
      { 'Product Name': 'Matte Lipstick', 'Brand': 'Lakme' }, // missing category, price, sku, image
      { 'Product Name': 'Hydra Serum', 'Category': 'Skin Care', 'MRP': 599, 'Selling Price': 499 } // missing sku, image
    ];
    const parsed = parseFlexibleExcelRows(rawExcel, []);
    assert.equal(parsed.length, 2);
    assert.ok(parsed[0].sku && parsed[0].sku.length >= 6, 'SKU auto-generated for row 1');
    assert.ok(parsed[1].sku && parsed[1].sku.length >= 6, 'SKU auto-generated for row 2');
    assert.notEqual(parsed[0].sku, parsed[1].sku);
    assert.equal(parsed[0].imageStatus, 'pending');
    assert.equal(parsed[0].draftStatus, 'incomplete');
    assert.ok(parsed[0].missingFields.includes('Category'));
    assert.ok(parsed[0].missingFields.includes('Selling Price / MRP'));
    assert.equal(parsed[1].draftStatus, 'ready');
  });

  it('2. Two-Stage Validation: allows valid products to publish while keeping incomplete rows in draft', () => {
    const parsed = parseFlexibleExcelRows([
      { 'Product Name': 'Incomplete Item' },
      { 'Product Name': 'Ready Item', 'Category': 'Makeup', 'Selling Price': 299 }
    ]);
    const { validRows, incompleteRows } = splitRowsForPublish(parsed);
    assert.equal(validRows.length, 1);
    assert.equal(incompleteRows.length, 1);
    assert.equal(validRows[0].name, 'Ready Item');
    assert.equal(incompleteRows[0].name, 'Incomplete Item');
  });

  it('3. Multi-Draft Auto-Save & Crash Recovery (Save, List, Rename, Duplicate, Delete)', async () => {
    const draftId = 'draft_test_recovery_1';
    const sampleRows = Array.from({ length: 100 }, (_, i) => ({
      _id: `r_${i}`,
      name: `Product ${i + 1}`,
      category: 'Makeup',
      mrp: 400,
      generalPrice: 350
    }));

    const { meta } = await saveDraftLocally({ id: draftId, name: 'November Upload', source: 'excel' }, sampleRows);
    assert.equal(meta.row_count, 100);
    assert.equal(meta.ready_count, 100);

    const loaded = await loadDraftSession(draftId);
    assert.equal(loaded.rows.length, 100);
    assert.equal(loaded.rows[99].name, 'Product 100');

    const renamed = await renameDraftSession(draftId, 'November Final Upload');
    assert.equal(renamed.name, 'November Final Upload');

    const dup = await duplicateDraftSession(draftId);
    assert.ok(dup.name.includes('(COPY)'));

    const all = await listDraftSessions();
    assert.ok(all.length >= 2);

    await deleteDraftSession(draftId);
    await deleteDraftSession(dup.id);
  });

  it('4. Performance & Scale: parses, auto-saves, and batch-imports 10,000 products with unique SKUs', async () => {
    const raw10k = Array.from({ length: 10000 }, (_, i) => ({
      'Product Name': `Beauty Product ${i + 1}`,
      'Category': i % 2 === 0 ? 'Makeup' : 'Skin Care',
      'Brand': 'Salbeau',
      'MRP': 500,
      'Selling Price': 450
    }));

    const t0 = Date.now();
    const parsed = parseFlexibleExcelRows(raw10k, []);
    assert.equal(parsed.length, 10000);

    // Verify 100% unique SKUs across 10,000 rows
    const uniqueSkus = new Set(parsed.map(r => r.sku));
    assert.equal(uniqueSkus.size, 10000);

    // Save 10,000 rows into chunked draft storage (CHUNK_SIZE = 150)
    const { chunks } = await saveDraftLocally({ id: 'draft_10k_perf', name: '10K Scale Test' }, parsed);
    assert.equal(chunks.length, Math.ceil(10000 / 150)); // 10,000 / 150 per chunk = 67 chunks

    const loaded10k = await loadDraftSession('draft_10k_perf');
    assert.equal(loaded10k.rows.length, 10000);

    // Execute batched import (250 per batch = 40 batches)
    let latestProg = null;
    const importRes = await executeBatchedBulkImport({
      rows: parsed,
      draftId: 'draft_10k_perf',
      batchSize: 250,
      saveBatchFn: async (batch) => ({ inserted: batch.length, updated: 0 }),
      onProgress: (p) => { latestProg = p; }
    });

    const elapsedMs = Date.now() - t0;
    assert.equal(importRes.total, 10000);
    assert.equal(importRes.completed, 10000);
    assert.equal(importRes.failed, 0);
    assert.equal(latestProg.percent, 100);
    assert.ok(elapsedMs < 15000, `10k parse + chunked save + 40-batch import took ${elapsedMs}ms`);

    await deleteDraftSession('draft_10k_perf');
  });

  it('5. Missing fields & draft status helpers classify incomplete products accurately', () => {
    assert.equal(computeDraftRowStatus({}), 'draft');
    assert.equal(computeDraftRowStatus({ name: 'Lipstick' }), 'incomplete');
    assert.equal(computeDraftRowStatus({ name: 'Lipstick', category: 'Lips', generalPrice: 250 }), 'ready');
    const missing = getMissingFieldsForRow({ name: 'Lipstick' });
    assert.ok(missing.includes('Category'));
    assert.ok(missing.includes('Brand'));
  });
});
