import assert from 'node:assert/strict';
import { test } from 'node:test';
import { orderBagCode } from '../src/lib/order-utils';

test('bag references are four digits from both hexadecimal and legacy order IDs', () => {
  assert.equal(orderBagCode('#SAS-0812a3b4c5d6e7f8'), '5678');
  assert.equal(orderBagCode('#SAS-12045'), '2045');
  assert.equal(orderBagCode('#SAS-acbe12f'), '0012');
});
