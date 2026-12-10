/**
 * Utility functions for parsing and formatting delivery slot preferences
 * and persistent rider assignment encoding.
 */

export function parseDeliverySlot(slotString?: string | null): {
  slot: string;
  riderName?: string;
  riderPhone?: string;
} {
  if (!slotString) {
    return { slot: 'express', riderName: undefined, riderPhone: undefined };
  }

  const parts = slotString.split('|rider:');
  const slot = parts[0] || 'express';

  if (parts.length > 1) {
    const riderInfo = parts[1].split(':');
    const riderName = riderInfo[0]?.trim() || undefined;
    const riderPhone = riderInfo[1]?.trim() || undefined;
    return { slot, riderName, riderPhone };
  }

  return { slot, riderName: undefined, riderPhone: undefined };
}

export function orderBagCode(orderId: string): string {
  return orderId.replace(/\D/g, '').slice(-4).padStart(4, '0');
}
