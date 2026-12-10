export type PendingOrderStatus = { expected: number; next: number };

export function presentOrderStatuses<T extends { id: string; status: number }>(
  orders: T[], pending: Record<string, PendingOrderStatus>,
): T[] {
  return orders.map((order) => {
    const change = pending[order.id];
    return change && order.status === change.expected ? { ...order, status: change.next } : order;
  });
}

export function receiptCoupon(subtotal: number, deliveryFee: number, total: number): number {
  return Math.max(0, Math.round((subtotal + deliveryFee - total) * 100) / 100);
}
