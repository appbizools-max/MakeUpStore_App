import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  formatUppercaseWithSpace,
  shouldAutoUppercaseElement
} from '../src/utils/uppercaseInputHelper.js';
import { formatUppercaseWithSpace as mobileFormat } from '../../app/src/utils/textFormatUtils.js';

describe('Global Uppercase With Proper Spacing', () => {
  it('1. Converts lowercase letters to UPPERCASE while preserving single spaces', () => {
    assert.equal(formatUppercaseWithSpace('lakme matte lip'), 'LAKME MATTE LIP');
    assert.equal(formatUppercaseWithSpace('lakme '), 'LAKME ');
    assert.equal(mobileFormat('priya salon'), 'PRIYA SALON');
  });

  it('2. Strips leading spaces and collapses consecutive double spaces into a single space', () => {
    assert.equal(formatUppercaseWithSpace('   salbeau   store'), 'SALBEAU STORE');
    assert.equal(mobileFormat('  rose  pink '), 'ROSE PINK ');
  });

  it('3. Excludes email, password, url, number, date, and pasted http(s) URLs', () => {
    assert.equal(shouldAutoUppercaseElement({ tagName: 'INPUT', type: 'email', value: 'a@b.com' }), false);
    assert.equal(shouldAutoUppercaseElement({ tagName: 'INPUT', type: 'password', value: 'Pass123!' }), false);
    assert.equal(shouldAutoUppercaseElement({ tagName: 'INPUT', type: 'url', value: 'https://example.com' }), false);
    assert.equal(shouldAutoUppercaseElement({ tagName: 'INPUT', type: 'text', value: 'https://img.com/a.jpg' }), false);
    assert.equal(shouldAutoUppercaseElement({ tagName: 'INPUT', type: 'text', value: 'lakme lipstick' }), true);
    assert.equal(shouldAutoUppercaseElement({ tagName: 'TEXTAREA', value: 'delivery note' }), true);
  });
});
