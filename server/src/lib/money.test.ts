import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountInWords, calculateInvoice, fromCents, integerToIndianWords, toCents } from './money.js';

test('toCents / fromCents round-trip', () => {
  assert.equal(toCents('0'), 0);
  assert.equal(toCents('12.5'), 1250);
  assert.equal(toCents('12.05'), 1205);
  assert.equal(toCents('-3.10'), -310);
  assert.equal(fromCents(1205), '12.05');
  assert.equal(fromCents(-5), '-0.05');
  assert.throws(() => toCents('1.234'));
  assert.throws(() => toCents('abc'));
});

test('calculateInvoice without tax', () => {
  const r = calculateInvoice([{ amount: '25000' }, { amount: '2500.25' }], 'none', '18');
  assert.deepEqual(r.lines.map((l) => l.amount), ['25000.00', '2500.25']);
  assert.equal(r.subtotal, '27500.25');
  assert.equal(r.taxTotal, '0.00');
  assert.equal(r.total, '27500.25');
});

test('calculateInvoice with IGST', () => {
  const r = calculateInvoice([{ amount: '1000' }], 'igst', '18');
  assert.equal(r.igstAmount, '180.00');
  assert.equal(r.total, '1180.00');
});

test('calculateInvoice with CGST+SGST splits the combined rate', () => {
  const r = calculateInvoice([{ amount: '999.99' }], 'cgst_sgst', '18');
  // 9% of 999.99 = 89.9991 -> 90.00 each
  assert.equal(r.cgstAmount, '90.00');
  assert.equal(r.sgstAmount, '90.00');
  assert.equal(r.total, '1179.99');
});

test('Indian number words', () => {
  assert.equal(integerToIndianWords(105), 'One Hundred Five');
  assert.equal(integerToIndianWords(150000), 'One Lakh Fifty Thousand');
  assert.equal(integerToIndianWords(12345678), 'One Crore Twenty Three Lakh Forty Five Thousand Six Hundred Seventy Eight');
  assert.equal(amountInWords('1180.50'), 'Indian Rupees One Thousand One Hundred Eighty and Fifty Paise Only');
  assert.equal(amountInWords('0'), 'Indian Rupees Zero Only');
});
