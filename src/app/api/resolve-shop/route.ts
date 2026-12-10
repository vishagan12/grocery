import { NextResponse } from 'next/server';
import { DEFAULT_SHOP_COORDS, SHOP_MAPS_URL } from '@/lib/geofence';

export function GET() {
  return NextResponse.json(
    { ...DEFAULT_SHOP_COORDS, shopUrl: SHOP_MAPS_URL },
    { headers: { 'Cache-Control': 'public, s-maxage=300' } }
  );
}
