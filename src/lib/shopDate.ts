export type ShopPeriod = 'today' | 'yesterday' | '7days' | 'month' | 'all';

const day = 86_400_000;
const offset = 330 * 60_000; // Asia/Kolkata uses UTC+05:30.

export function shopDate(value: number | string | Date = new Date()): string {
  return new Date(new Date(value).getTime() + offset).toISOString().slice(0, 10);
}

export function shopHour(value: string): number {
  return new Date(Date.parse(value) + offset).getUTCHours();
}

export function shopPeriod(period: ShopPeriod, now = new Date()) {
  const midnight = Date.parse(shopDate(now) + 'T00:00:00+05:30');
  const lastDay = midnight - (period === 'yesterday' ? day : 0);
  const days = period === '7days' ? 7 : period === 'month' ? 30 : 1;
  return {
    from: period === 'all' ? undefined : new Date(lastDay - (days - 1) * day).toISOString(),
    to: new Date(lastDay + day).toISOString(),
  };
}
