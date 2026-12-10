export interface RiderSession {
  id: string;
  name: string;
  phone: string;
  vehicle: string;
  shiftStatus: 'active' | 'on_break';
  loginTime: string;
}

export function parseRiderSession(input: unknown): RiderSession | null {
  if (!input || typeof input !== 'object') return null;
  const value = input as Record<string, unknown>;
  if (typeof value.id !== 'string' || !value.id || typeof value.name !== 'string') return null;
  return {
    id: value.id,
    name: value.name,
    phone: typeof value.phone === 'string' ? value.phone : '',
    vehicle: typeof value.vehicle === 'string' && value.vehicle.trim() ? value.vehicle : 'Two Wheeler',
    shiftStatus: value.shiftStatus === 'on_break' ? 'on_break' : 'active',
    loginTime: typeof value.loginTime === 'string' ? value.loginTime : new Date().toISOString(),
  };
}

export async function signOutStaff(request = fetch): Promise<boolean> {
  try {
    const response = await request('/api/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'logout' }),
    });
    return response.ok && (await response.json()).success === true;
  } catch {
    return false;
  }
}
