import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calculateDistanceKm, isWithinDeliveryRadius } from '../src/lib/geofence';

test('delivery eligibility uses unrounded distances and accepts zero coordinates', () => {
  const degrees = (km: number) => km * 180 / (6371 * Math.PI);
  assert.equal(isWithinDeliveryRadius(calculateDistanceKm(0, 0, degrees(2.999), 0)), true);
  assert.equal(isWithinDeliveryRadius(calculateDistanceKm(0, 0, degrees(3.001), 0)), false);
  assert.equal(isWithinDeliveryRadius(3), true);
});

test('invalid coordinates cannot pass the delivery-radius check', () => {
  for (const [lat, lng] of [[NaN, 78], [Infinity, 78], [91, 78], [10, -181]]) {
    assert.equal(isWithinDeliveryRadius(calculateDistanceKm(10, 78, lat, lng)), false);
  }
});
