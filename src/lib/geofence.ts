export const SHOP_MAPS_URL = 'https://maps.app.goo.gl/FTHC6VPFxUGZy71Y6';
export const MAX_DELIVERY_RADIUS_KM = 3.0;

export function validCoordinates(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lng) && Math.abs(lng) <= 180;
}

const shopLat = Number(process.env.NEXT_PUBLIC_SHOP_LAT?.trim() || NaN);
const shopLng = Number(process.env.NEXT_PUBLIC_SHOP_LNG?.trim() || NaN);
export const DEFAULT_SHOP_COORDS = validCoordinates(shopLat, shopLng)
  ? { lat: shopLat, lng: shopLng }
  : { lat: 9.963263, lng: 78.158727 };

/**
 * Standard Haversine distance calculation between two GPS coordinates
 * Returns unrounded kilometers for delivery eligibility checks.
 */
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  if (!validCoordinates(lat1, lon1) || !validCoordinates(lat2, lon2)) return NaN;
  if (lat1 === lat2 && lon1 === lon2) return 0;

  const R = 6371; // Earth radius in kilometers
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(Math.min(1, a)));
}

/**
 * Strict 3.0 km radius delivery check
 */
export function isWithinDeliveryRadius(distanceKm: number): boolean {
  return typeof distanceKm === 'number' && distanceKm <= MAX_DELIVERY_RADIUS_KM && distanceKm >= 0;
}
