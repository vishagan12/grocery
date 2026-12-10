import { readRequestJson } from '@/lib/requestBody';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { logger, handleApiError } from '@/lib/logger';
import { products as fallbackCatalog } from '@/data/products';
import { parseDeliverySlot, orderBagCode } from '@/lib/order-utils';
import { requireRider } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

const RiderPatchSchema = z.object({
  action: z.enum(['CHANGE_PASSWORD', 'UPDATE_STATUS']).optional(),
  orderId: z.string().min(1).optional(),
  status: z.number().int().min(0).max(4).optional(),
  paymentCollectedMethod: z.string().max(50).optional(),
  newPassword: z.string().min(6).max(100).optional(),
});

export async function GET(req: NextRequest) {
  // 1. Verify caller has authenticated rider role and active profile
  const auth = await requireRider(req);
  if (auth instanceof NextResponse) {
    return auth;
  }

  const { supabase: sessionDb, riderProfile } = auth;

  try {
    const { searchParams } = new URL(req.url);
    const rider = {
      id: riderProfile.id, name: riderProfile.full_name, username: riderProfile.username,
      phone: riderProfile.phone, vehicle: riderProfile.vehicle_info,
    };
    if (searchParams.get('profile') === '1') {
      return NextResponse.json({ rider }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const rawCode = (searchParams.get('code') || searchParams.get('id') || '').trim();
    const tab = searchParams.get('tab') || 'all'; // 'ready', 'active', 'delivered', 'all'

    // If no code provided, fetch orders list strictly assigned to this rider
    if (!rawCode) {
      const assigned = () => sessionDb.from('orders').select('*, order_items(*)', { count: 'exact' })
        .eq('assigned_rider_id', riderProfile.id)
        .order('created_at', { ascending: false }).order('id');
      const [current, history] = await Promise.all([
        tab === 'delivered' ? null : assigned()
          .in('status', tab === 'ready' ? [0, 1] : tab === 'active' ? [2] : [0, 1, 2]).range(0, 999),
        tab === 'all' || tab === 'delivered' ? assigned().eq('status', 3).limit(30) : null,
      ]);
      if (current?.error || history?.error || (current?.count ?? 0) > (current?.data?.length ?? 0)) {
        return NextResponse.json({ error: 'Assignments unavailable' }, { status: 503 });
      }
      const rawOrders = [...(current?.data ?? []), ...(history?.data ?? [])];

      const mappedOrders = (rawOrders ?? []).map((o: any) => {
        const { slot } = parseDeliverySlot(o.delivery_slot);
        return {
          id: o.id,
          customerName: o.customer_name || 'Customer',
          phone: o.phone || '',
          address: o.address || '',
          lat: o.lat || null,
          lng: o.lng || null,
          distanceKm: typeof o.distance_km === 'number' ? o.distance_km : 1.8,
          total: Number(o.total || 0),
          paymentMethod: o.payment_method || 'cod',
          paymentStatus: o.payment_status || 'pending',
          status: typeof o.status === 'number' ? o.status : 0,
          deliverySlot: slot,
          isForSomeoneElse: Boolean(o.is_for_someone_else),
          recipientName: o.recipient_name || undefined,
          recipientPhone: o.recipient_phone || undefined,
          assignedRiderId: o.assigned_rider_id,
          assignedRiderName: riderProfile.full_name,
          assignedRiderPhone: riderProfile.phone,
          createdAt: o.created_at || new Date().toISOString(),
          itemCount: Array.isArray(o.order_items) ? o.order_items.length : 1,
        };
      });

      return NextResponse.json({
        orders: mappedOrders,
        rider,
      });
    }

    let orderId = rawCode;
    if (/^\d{4}$/.test(rawCode) && !searchParams.has('id')) {
      const { data: active, error } = await sessionDb.from('orders').select('id')
        .eq('assigned_rider_id', riderProfile.id).in('status', [0, 1, 2]).limit(201);
      if (error) throw error;
      const matches = (active ?? []).filter((order: { id: string }) => orderBagCode(order.id) === rawCode);
      if ((active?.length ?? 0) > 200 || matches.length > 1) {
        return NextResponse.json({ error: 'Bag code is ambiguous. Open the order from your assignments.' }, { status: 409 });
      }
      if (matches.length === 0) {
        return NextResponse.json({ error: 'No active assignment has that bag code' }, { status: 404 });
      }
      orderId = matches[0].id;
    }

    const { data: matchedOrders, error } = await sessionDb
      .from('orders')
      .select('*, order_items(*)')
      .eq('assigned_rider_id', riderProfile.id)
      .eq('id', orderId)
      .limit(1);

    if (error) {
      throw error;
    }

    if (!matchedOrders || matchedOrders.length === 0) {
      return NextResponse.json(
        { error: 'Order not found or not assigned to your route' },
        { status: 404 }
      );
    }

    const orderRow = matchedOrders[0];
    const { slot } = parseDeliverySlot(orderRow.delivery_slot);

    // Fetch catalog names only for items in this specific order (prevents full-table scan)
    const productIds = Array.from(
      new Set(
        Array.isArray(orderRow.order_items)
          ? orderRow.order_items.map((item: any) => item.product_id).filter(Boolean)
          : []
      )
    );

    const { data: catalogProducts } = productIds.length > 0
      ? await sessionDb
          .from('products')
          .select('id, name_en, name_ta')
          .in('id', productIds)
      : { data: [] };

    const items = Array.isArray(orderRow.order_items)
      ? orderRow.order_items.map((item: any) => {
          const match: any = (catalogProducts || []).find((p: any) => p.id === item.product_id) ||
            fallbackCatalog.find((p) => p.id === item.product_id);
          return {
            id: item.id,
            productId: item.product_id,
            nameEn: match?.name_en || match?.nameEn || item.product_id,
            nameTa: match?.name_ta || match?.nameTa || '',
            variantLabel: item.variant_label || '1 pack',
            price: Number(item.price || 0),
            quantity: Number(item.quantity || 1),
          };
        })
      : [];

    return NextResponse.json({
      order: {
        id: orderRow.id,
        customerName: orderRow.customer_name || 'Valued Customer',
        phone: orderRow.phone || '',
        address: orderRow.address || '',
        lat: orderRow.lat || 9.9252,
        lng: orderRow.lng || 78.1198,
        distanceKm: typeof orderRow.distance_km === 'number' ? orderRow.distance_km : 1.8,
        total: Number(orderRow.total || 0),
        paymentMethod: orderRow.payment_method || 'cod',
        paymentStatus: orderRow.payment_status || 'pending',
        status: typeof orderRow.status === 'number' ? orderRow.status : 0,
        deliverySlot: slot,
        createdAt: orderRow.created_at || new Date().toISOString(),
        isForSomeoneElse: Boolean(orderRow.is_for_someone_else),
        recipientName: orderRow.recipient_name || undefined,
        recipientPhone: orderRow.recipient_phone || undefined,
        assignedRiderName: riderProfile.full_name,
        assignedRiderPhone: riderProfile.phone,
        items,
      },
    });
  } catch (err: any) {
    logger.error('RIDER_GET_FAILED', 'Failed to fetch rider order details', { error: err.message });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  // 1. Verify caller has authenticated rider role and active profile
  const auth = await requireRider(req);
  if (auth instanceof NextResponse) {
    return auth;
  }

  const { supabase: sessionDb, riderProfile } = auth;

  try {
    const rawBody = await readRequestJson(req);
    if (rawBody instanceof NextResponse) return rawBody;
    const parsed = RiderPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      const issueMsg = parsed.error.issues[0]?.message || 'Invalid payload format';
      return NextResponse.json({ error: issueMsg, issues: parsed.error.format() }, { status: 400 });
    }
    const body = parsed.data;
    const { action, orderId, status, paymentCollectedMethod, newPassword } = body;

    // Self-service password change for rider
    if (action === 'CHANGE_PASSWORD') {
      if (!newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
        return NextResponse.json({ error: 'New password must be at least 6 characters' }, { status: 400 });
      }

      const { error: pwErr } = await sessionDb.auth.updateUser({
        password: newPassword,
      });

      if (pwErr) {
        return NextResponse.json({ error: 'Could not update password' }, { status: 400 });
      }

      logger.info('RIDER_PASSWORD_CHANGED', `Rider ${riderProfile.username} updated password`);
      return NextResponse.json({ success: true, message: 'Password updated successfully' });
    }

    if (!orderId || typeof status !== 'number') {
      return NextResponse.json({ error: 'orderId and numeric status required' }, { status: 400 });
    }

    // Call public.rider_update_order_status RPC with rider's authenticated session
    // The RPC strictly validates assignment to current auth user and enforces valid transitions (0/1 -> 2, 2 -> 3)
    const { data: rpcResult, error: rpcError } = await sessionDb.rpc('rider_update_order_status', {
      p_order_id: orderId,
      p_new_status: status,
      p_payment_status: status === 3 && paymentCollectedMethod === 'cash' ? 'paid' : null,
    });

    if (rpcError) {
      logger.warn('RIDER_RPC_UPDATE_FAILED', 'Failed to update order status', { code: rpcError.code });
      if (rpcError.code === '42501') return NextResponse.json({ error: 'Assigned order unavailable' }, { status: 403 });
      return NextResponse.json({ error: 'Failed to update order status' }, { status: 400 });
    }

    logger.info('RIDER_ORDER_STATUS_UPDATED', `Rider ${riderProfile.username} updated order ${orderId} to ${status}`, {
      orderId,
      status,
    });

    return NextResponse.json({
      success: true,
      orderId,
      status,
      paymentStatus: rpcResult?.payment_status || 'pending',
    });
  } catch (err: any) {
    logger.error('RIDER_PATCH_FAILED', 'Failed to update rider order status', { error: err.message });
    return NextResponse.json({ error: 'Operation failed' }, { status: 500 });
  }
}
