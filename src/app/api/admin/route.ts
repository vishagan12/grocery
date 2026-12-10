import type { Tables } from '@/lib/database.types';
import { readRequestJson } from '@/lib/requestBody';
import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import crypto from 'crypto';
import { z } from 'zod';
import { supabase as defaultAnonSupabase } from '@/lib/supabase';
import { logger, handleApiError } from '@/lib/logger';
import { sanitizeInput } from '@/lib/resilience';
import { shopPeriod, type ShopPeriod } from '@/lib/shopDate';
import { parseDeliverySlot } from '@/lib/order-utils';
import { requireAdmin, createServerAdminClient, riderUsernameToSyntheticEmail } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

const CsvRowSchema = z.object({
  itemNameOrId: z.string().trim().min(1).max(200),
  variantLabel: z.string().trim().max(80).optional(),
  price: z.number().positive().max(1_000_000).optional(),
  mrp: z.number().positive().max(1_000_000).optional(),
  stockQty: z.number().int().nonnegative().max(2_147_483_647).optional(),
});
const CsvRowsSchema = z.array(CsvRowSchema).min(1).max(500);
const CsvBodySchema = z.union([CsvRowsSchema, z.object({ rows: CsvRowsSchema }).transform(({ rows }) => rows)]);

const OrderTransitionSchema = z.object({
  orderId: z.string().min(1).max(100),
  status: z.number().int().min(1).max(3),
  expectedStatus: z.number().int().min(0).max(4).optional(),
  paymentStatus: z.enum(['pending', 'paid', 'failed', 'cancelled']).optional(),
  reason: z.string().trim().max(300).optional(),
});

// URL validation helper (http/https only)
function isValidImageUrl(urlStr: string): boolean {
  if (!urlStr || typeof urlStr !== 'string') return false;
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Revalidates public catalog ISR caches across edge & CDN
function triggerCatalogRevalidation() {
  try {
    revalidatePath('/api/catalog');
    revalidatePath('/');
    revalidatePath('/products');
  } catch (err: any) {
    logger.warn('REVALIDATE_PATH_WARNING', err.message);
  }
}

export async function GET(req: NextRequest) {
  // 1. Enforce admin role authentication
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) {
    return auth;
  }
  const sessionDb = auth.supabase;

  try {
    const report = req.nextUrl.searchParams.get('report');
    if (report !== null) {
      const periods = ['today', 'yesterday', '7days', 'month', 'all'];
      if (!periods.includes(report)) return NextResponse.json({ error: 'Invalid report period' }, { status: 400 });
      const bounds = shopPeriod(report as ShopPeriod);
      const { data, error } = await sessionDb.rpc('admin_report_orders', {
        p_until: bounds.to, p_since: bounds.from,
      });
      if (error?.code === '54000') {
        return NextResponse.json({ error: 'Choose a shorter reporting period.' }, { status: 422 });
      }
      if (error || !Array.isArray(data)) throw new Error('Report unavailable');
      return NextResponse.json({ orders: data }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    // Read pagination parameters from query string (default 100, max 200)
    const page = Math.max(1, parseInt(req.nextUrl.searchParams.get('page') || '1', 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.nextUrl.searchParams.get('limit') || '100', 10) || 100));
    const offset = (page - 1) * limit;

    // Concurrently fetch orders, products+variants, categories, riders, and feature flags in parallel
    const [
      { data: historyOrders, error: ordersError, count: historyCount },
      { data: activeOrders, error: activeOrdersError, count: activeCount },
      { data: rawProducts, error: productsError },
      { data: rawCategories, error: categoriesError },
      { data: rawRiders, error: ridersError },
      { data: rawFlags, error: flagsError },
    ] = await Promise.all([
      sessionDb
        .from('orders')
        .select('*, order_items(*)', { count: 'exact' })
        .in('status', [3, 4]).order('created_at', { ascending: false }).order('id'),
      sessionDb.from('orders').select('*, order_items(*)', { count: 'exact' })
        .in('status', [0, 1, 2]).order('created_at', { ascending: false }).order('id').range(0, 999),
      sessionDb
        .from('products')
        .select('id, name_en, name_ta, category_id, image, in_stock, search_aliases, product_variants(*)')
        .order('id')
        .range(offset, offset + limit - 1),
      sessionDb
        .from('categories')
        .select('*'),
      sessionDb
        .from('riders')
        .select('*')
        .order('created_at', { ascending: false }),
      sessionDb
        .from('feature_flags')
        .select('key, enabled'),
    ]);

    if (ordersError || activeOrdersError || (activeCount ?? 0) > (activeOrders?.length ?? 0) || productsError || categoriesError || ridersError || flagsError) {
      return NextResponse.json({ error: 'Dashboard data temporarily unavailable' }, {
        status: 503, headers: { 'Cache-Control': 'no-store' },
      });
    }

    const categories = (rawCategories ?? []).map((category: Tables<'categories'>) => ({
      id: category.id, nameEn: category.name_en, nameTa: category.name_ta || '', image: category.image || '',
    }));
    const isAcceptingOrders = rawFlags?.find((flag: Pick<Tables<'feature_flags'>, 'key' | 'enabled'>) => flag.key === 'accepting_orders')?.enabled === true;
    const products: (Tables<'products'> & { product_variants: Tables<'product_variants'>[] })[] = rawProducts ?? [];
    const catalog = products.map((product) => ({
      id: product.id,
      nameEn: product.name_en,
      nameTa: product.name_ta,
      categoryId: product.category_id,
      image: product.image,
      inStock: Boolean(product.in_stock),
      variants: (product.product_variants ?? []).map((variant) => ({
        id: variant.id, label: variant.label,
        price: Number(variant.price), mrp: Number(variant.mrp), stock_qty: variant.stock_qty,
      })),
    }));

    const ridersById = new Map<string, Pick<Tables<'riders'>, 'full_name' | 'phone'>>(
      (rawRiders ?? []).map((rider: Tables<'riders'>) => [rider.id, rider]),
    );
    const orders = [...(activeOrders ?? []), ...(historyOrders ?? [])].map((o: any) => ({
      id: o.id,
      customerName: o.customer_name || 'Valued Customer',
      phone: o.phone || '',
      address: o.address || '',
      lat: typeof o.lat === 'number' ? o.lat : null,
      lng: typeof o.lng === 'number' ? o.lng : null,
      distanceKm: typeof o.distance_km === 'number' ? o.distance_km : 1.8,
      subtotal: Number(o.subtotal || 0),
      discount: Number(o.discount || 0),
      deliveryFee: Number(o.delivery_fee || 0),
      total: Number(o.total || 0),
      paymentMethod: o.payment_method || 'cod',
      paymentStatus: o.payment_status || 'pending',
      status: typeof o.status === 'number' ? o.status : 0,
      deliverySlot: parseDeliverySlot(o.delivery_slot).slot,
      createdAt: o.created_at || new Date().toISOString(),
      isForSomeoneElse: Boolean(o.is_for_someone_else),
      recipientName: o.recipient_name || undefined,
      recipientPhone: o.recipient_phone || undefined,
      assignedRiderId: o.assigned_rider_id || undefined,
      assignedRiderName: ridersById.get(o.assigned_rider_id)?.full_name || (!o.assigned_rider_id && parseDeliverySlot(o.delivery_slot).riderName) || undefined,
      assignedRiderPhone: ridersById.get(o.assigned_rider_id)?.phone || (!o.assigned_rider_id && parseDeliverySlot(o.delivery_slot).riderPhone) || undefined,
      items: Array.isArray(o.order_items)
        ? o.order_items.map((item: any) => {
            const prod = catalog.find((p) => p.id === item.product_id);
            return {
              id: item.id,
              productId: item.product_id,
              productNameEn: prod?.nameEn || item.product_id,
              productNameTa: prod?.nameTa || '',
              variantLabel: item.variant_label || '1 pack',
              price: Number(item.price || 0),
              quantity: Number(item.quantity || 1),
            };
          })
        : [],
    }));

    const riders = (rawRiders || []).map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      username: r.username,
      name: r.full_name,
      phone: r.phone,
      vehicle: r.vehicle_info || 'Hero Splendor',
      vehiclePlate: '',
      isActive: Boolean(r.is_active),
      status: r.is_active ? 'available' : 'offline',
      joinedDate: r.created_at ? r.created_at.slice(0, 10) : new Date().toISOString().slice(0, 10),
    }));

    return NextResponse.json({
      orders,
      catalog,
      categories,
      riders,
      acceptingOrders: isAcceptingOrders,
      hasMoreHistory: (historyCount ?? 0) > offset + limit,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err: any) {
    logger.error('ADMIN_GET_FAILED', 'Failed to fetch admin dashboard data', { error: err.message });
    return NextResponse.json({ error: 'Dashboard data temporarily unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}

export async function PATCH(req: NextRequest) {
  // 1. Enforce admin role authentication
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) {
    return auth;
  }
  const sessionDb = auth.supabase;

  try {
    const rawBody = await readRequestJson(req);
    if (rawBody instanceof NextResponse) return rawBody;
    const AdminActionSchema = z.object({
      action: z.string().min(1, 'Valid action is required'),
    }).passthrough();

    const parsed = AdminActionSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Valid action is required' }, { status: 400 });
    }
    const body = rawBody as Record<string, any>;
    const { action } = body;

    // -------------------------------------------------------------------------
    // a) UPDATE_ORDER_STATUS
    // -------------------------------------------------------------------------
    if (action === 'UPDATE_ORDER_STATUS' || action === 'CANCEL_ORDER') {
      const cancelling = action === 'CANCEL_ORDER';
      const transition = OrderTransitionSchema.safeParse(cancelling ? { ...body, status: 1 } : body);
      if (!transition.success) {
        return NextResponse.json({ error: 'Invalid order update' }, { status: 400 });
      }
      const { orderId, status, expectedStatus, paymentStatus, reason } = transition.data;
      const { data: result, error } = await sessionDb.rpc('admin_transition_order', {
        p_order_id: orderId,
        p_new_status: cancelling ? 4 : status,
        p_expected_status: expectedStatus,
        p_payment_status: cancelling ? undefined : paymentStatus,
        p_cancel_reason: cancelling && reason ? sanitizeInput(reason, 300) : undefined,
      });
      if (error?.code === '40001') {
        return NextResponse.json({ error: 'Order state changed or requires reconciliation. Refresh the order.' }, { status: 409 });
      }
      if (error?.code === 'P0002') return NextResponse.json({ error: 'Order unavailable' }, { status: 404 });
      if (error || !result) throw error ?? new Error('Order update could not be confirmed');
      logger.info('ADMIN_ORDER_STATUS_UPDATED', 'Order status saved', { orderId, status: result.status });
      return NextResponse.json({ success: true, orderId, status: result.status, paymentStatus: result.paymentStatus });
    }

    // -------------------------------------------------------------------------
    // b) UPDATE_VARIANT_STOCK_PRICE
    // -------------------------------------------------------------------------
    if (action === 'UPDATE_VARIANT_STOCK_PRICE') {
      const { variantId, productId, price, mrp, stockQty } = body;
      if (!productId || typeof productId !== 'string') {
        return NextResponse.json({ error: 'productId is required' }, { status: 400 });
      }

      // Input validations: price > 0, mrp >= price, stockQty >= 0
      const updatePayload: Record<string, number> = {};
      if (price !== undefined) {
        if (typeof price !== 'number' || price <= 0 || isNaN(price)) {
          return NextResponse.json({ error: 'Price must be a number greater than 0' }, { status: 400 });
        }
        updatePayload.price = price;
      }

      if (mrp !== undefined) {
        if (typeof mrp !== 'number' || mrp <= 0 || isNaN(mrp)) {
          return NextResponse.json({ error: 'MRP must be a number greater than 0' }, { status: 400 });
        }
        if (typeof price === 'number' && mrp < price) {
          return NextResponse.json({ error: 'MRP cannot be less than selling price' }, { status: 400 });
        }
        updatePayload.mrp = mrp;
      }

      if (stockQty !== undefined) {
        if (typeof stockQty !== 'number' || stockQty < 0 || isNaN(stockQty) || !Number.isInteger(stockQty)) {
          return NextResponse.json({ error: 'stockQty must be a non-negative integer' }, { status: 400 });
        }
        updatePayload.stock_qty = stockQty;
      }

      if (typeof variantId !== 'string' || Object.keys(updatePayload).length === 0) {
        return NextResponse.json({ error: 'Variant ID and at least one changed field are required' }, { status: 400 });
      }

      const { data: newInStock, error } = await sessionDb.rpc('admin_write_inventory', {
        p_product_id: productId, p_variant_id: variantId, p_changes: updatePayload,
      });
      if (error?.code === '23514') return NextResponse.json({ error: 'Price, MRP or stock is invalid' }, { status: 400 });
      if (error || newInStock === null) throw error ?? new Error('Inventory write unconfirmed');
      triggerCatalogRevalidation();


      return NextResponse.json({ success: true, inStock: newInStock, autoDisabled: stockQty !== undefined && !newInStock });
    }

    // -------------------------------------------------------------------------
    // c) TOGGLE_PRODUCT_STOCK
    // -------------------------------------------------------------------------
    if (action === 'TOGGLE_PRODUCT_STOCK') {
      const { productId, inStock } = body;
      if (!productId || typeof inStock !== 'boolean') {
        return NextResponse.json({ error: 'productId and boolean inStock required' }, { status: 400 });
      }

      await sessionDb
        .from('products')
        .update({ in_stock: inStock })
        .eq('id', productId).select('id').single().throwOnError();

      triggerCatalogRevalidation();


      return NextResponse.json({ success: true, productId, inStock });
    }

    // -------------------------------------------------------------------------
    // d) TOGGLE_STORE_STATUS
    // -------------------------------------------------------------------------
    if (action === 'TOGGLE_STORE_STATUS') {
      const { enabled } = body;
      if (typeof enabled !== 'boolean') {
        return NextResponse.json({ error: 'enabled boolean required' }, { status: 400 });
      }

      await sessionDb
        .from('feature_flags')
        .upsert({ key: 'accepting_orders', enabled }).select('key').single().throwOnError();

      triggerCatalogRevalidation();


      return NextResponse.json({ success: true, acceptingOrders: enabled });
    }

    // -------------------------------------------------------------------------
    // e) ASSIGN_RIDER (Uses admin_assign_rider RPC with admin's own session)
    // -------------------------------------------------------------------------
    if (action === 'ASSIGN_RIDER') {
      const { orderId, riderId, expectedRiderId } = body;
      if (typeof orderId !== 'string' || !z.uuid().safeParse(riderId).success ||
          (expectedRiderId !== undefined && !z.uuid().safeParse(expectedRiderId).success)) {
        return NextResponse.json({ error: 'Choose an active rider to assign' }, { status: 400 });
      }
      const { data: rpcResult, error: rpcError } = await sessionDb.rpc('admin_assign_rider_checked', {
        p_order_id: orderId, p_rider_id: riderId, p_expected_rider_id: expectedRiderId,
      });

      if (rpcError?.code === '40001') {
        return NextResponse.json({ error: 'Rider assignment changed. Refresh the order before replacing it.' }, { status: 409 });
      }
      if (rpcError) {
        logger.error('ADMIN_ASSIGN_RIDER_RPC_FAILED', rpcError.message, { orderId, riderId });
        return NextResponse.json({ error: rpcError.message || 'Failed to assign rider' }, { status: 400 });
      }

      return NextResponse.json({ success: true, orderId, rpcResult });
    }

    // -------------------------------------------------------------------------
    // g) CREATE_PRODUCT
    // -------------------------------------------------------------------------
    if (action === 'CREATE_PRODUCT') {
      const { product } = body;
      if (!product || !product.nameEn || !product.categoryId) {
        return NextResponse.json({ error: 'nameEn and categoryId are required' }, { status: 400 });
      }

      const id = product.id
        ? sanitizeInput(product.id)
        : sanitizeInput(product.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''));
      const nameEn = sanitizeInput(product.nameEn);
      const nameTa = sanitizeInput(product.nameTa || '');
      const categoryId = sanitizeInput(product.categoryId);

      let image = 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80';
      if (product.image && isValidImageUrl(product.image)) {
        image = product.image;
      } else if (product.image) {
        return NextResponse.json({ error: 'Invalid product image URL' }, { status: 400 });
      }

      const inStock = typeof product.inStock === 'boolean' ? product.inStock : true;

      const variants = Array.isArray(product.variants) && product.variants.length > 0
        ? product.variants.map((v: any) => {
            const price = Math.max(0.01, Number(v.price) || 0);
            const mrp = Math.max(price, Number(v.mrp) || price);
            const stockQty = Math.max(0, parseInt(v.stock_qty, 10) || 0);
            return {
              id: v.id || crypto.randomUUID(),
              product_id: id,
              label: sanitizeInput(v.label || '1 pack'),
              price,
              mrp,
              stock_qty: stockQty,
            };
          })
        : [{
            id: crypto.randomUUID(),
            product_id: id,
            label: 'Standard Pack',
            price: 50,
            mrp: 60,
            stock_qty: 20,
          }];

      const searchAliases = product.searchAliases ? sanitizeInput(product.searchAliases) : '';

      if (!id) return NextResponse.json({ error: 'Provide a valid product name or ID' }, { status: 400 });
      const { data: saved, error } = await sessionDb.rpc('admin_save_product', {
        p_id: id, p_create: true, p_variants: variants,
        p_changes: { name_en: nameEn, name_ta: nameTa, category_id: categoryId, image, in_stock: inStock, search_aliases: searchAliases },
      });
      if (error?.code === '23505') return NextResponse.json({ error: 'A product or variant with this identifier already exists' }, { status: 409 });
      if (error || !saved) throw error ?? new Error('Product write unconfirmed');
      triggerCatalogRevalidation();
      return NextResponse.json({ success: true, product: saved });
    }

    // -------------------------------------------------------------------------
    // h) UPDATE_PRODUCT
    // -------------------------------------------------------------------------
    if (action === 'UPDATE_PRODUCT') {
      const { product } = body;
      if (!product || !product.id) {
        return NextResponse.json({ error: 'product.id is required' }, { status: 400 });
      }

      const id = product.id;
      const updateData: Record<string, any> = {};
      if (product.nameEn) updateData.name_en = sanitizeInput(product.nameEn);
      if (product.nameTa !== undefined) updateData.name_ta = sanitizeInput(product.nameTa);
      if (product.categoryId) updateData.category_id = sanitizeInput(product.categoryId);
      if (product.searchAliases !== undefined) updateData.search_aliases = sanitizeInput(product.searchAliases);
      if (product.image) {
        if (!isValidImageUrl(product.image)) {
          return NextResponse.json({ error: 'Invalid product image URL' }, { status: 400 });
        }
        updateData.image = product.image;
      }
      const variantInput = z.array(z.object({
        id: z.uuid(), label: z.string().trim().min(1).max(150),
        price: z.number().positive(), mrp: z.number().positive(),
      }).refine((variant) => variant.mrp >= variant.price)).min(1).max(50).optional().safeParse(product.variants);
      const removed = z.array(z.uuid()).max(50).optional().safeParse(product.removedVariantIds);
      if (!variantInput.success || !removed.success) {
        return NextResponse.json({ error: 'Check the product packs and prices' }, { status: 400 });
      }
      const { data: saved, error } = await sessionDb.rpc('admin_save_product', {
        p_id: id, p_create: false, p_variants: variantInput.data?.map((variant) => ({
          ...variant, label: sanitizeInput(variant.label),
        })) ?? [], p_changes: updateData, p_remove: removed.data,
      });
      if (error?.code === '23505') return NextResponse.json({ error: 'A pack with this label already exists' }, { status: 409 });
      if (error || !saved) throw error ?? new Error('Product write unconfirmed');
      triggerCatalogRevalidation();
      return NextResponse.json({ success: true, product: saved });
    }

    // -------------------------------------------------------------------------
    // i) DELETE_PRODUCT
    // -------------------------------------------------------------------------
    if (action === 'DELETE_PRODUCT') {
      const { productId } = body;
      if (!productId) {
        return NextResponse.json({ error: 'productId is required' }, { status: 400 });
      }

      await sessionDb.from('products').delete().eq('id', productId).select('id').single().throwOnError();

      triggerCatalogRevalidation();


      return NextResponse.json({ success: true, productId });
    }

    // -------------------------------------------------------------------------
    // j) CREATE_CATEGORY / UPDATE_CATEGORY / DELETE_CATEGORY
    // -------------------------------------------------------------------------
    if (action === 'CREATE_CATEGORY' || action === 'UPDATE_CATEGORY') {
      const { category } = body;
      if (!category || !category.nameEn) {
        return NextResponse.json({ error: 'category.nameEn is required' }, { status: 400 });
      }

      const id = category.id
        ? sanitizeInput(category.id)
        : sanitizeInput(category.nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''));
      const nameEn = sanitizeInput(category.nameEn);
      const nameTa = sanitizeInput(category.nameTa || '');
      let image = 'https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&w=600&q=80';
      if (category.image && isValidImageUrl(category.image)) {
        image = category.image;
      }

      await sessionDb.from('categories').upsert({ id, name_en: nameEn, name_ta: nameTa, image }).throwOnError();

      return NextResponse.json({ success: true, category: { id, nameEn, nameTa, image } });
    }

    if (action === 'DELETE_CATEGORY') {
      const { categoryId } = body;
      if (!categoryId) {
        return NextResponse.json({ error: 'categoryId is required' }, { status: 400 });
      }

      await sessionDb.from('categories').delete().eq('id', categoryId).select('id').single().throwOnError();

      return NextResponse.json({ success: true, categoryId });
    }

    // -------------------------------------------------------------------------
    // k) BULK_TOGGLE_STOCK
    // -------------------------------------------------------------------------
    if (action === 'BULK_TOGGLE_STOCK') {
      const { productIds, inStock } = body;
      if (!Array.isArray(productIds) || typeof inStock !== 'boolean') {
        return NextResponse.json({ error: 'productIds array and inStock boolean required' }, { status: 400 });
      }

      await sessionDb.from('products').update({ in_stock: inStock }).in('id', productIds).throwOnError();

      return NextResponse.json({ success: true, productIds, inStock });
    }

    // -------------------------------------------------------------------------
    // l) CREATE_RIDER (Admin creates new delivery partner)
    // Transactional creation with rollback using Service Role Client
    // -------------------------------------------------------------------------
    if (action === 'CREATE_RIDER') {
      const { username, fullName, phone, password, vehicleInfo } = body;

      // 1. Validation
      const cleanUsername = (username || '').trim().toLowerCase();
      if (!/^[a-z0-9_]{3,30}$/.test(cleanUsername)) {
        return NextResponse.json({
          error: 'Username must be 3-30 characters with lowercase letters, digits, and underscores only',
        }, { status: 400 });
      }

      if (!fullName || typeof fullName !== 'string' || fullName.trim().length < 2) {
        return NextResponse.json({ error: 'Full name is required (at least 2 characters)' }, { status: 400 });
      }

      const cleanPhone = (phone || '').replace(/\D/g, '').slice(-10);
      if (cleanPhone.length !== 10) {
        return NextResponse.json({ error: 'Valid 10-digit phone number is required' }, { status: 400 });
      }

      if (!password || typeof password !== 'string' || password.length < 6) {
        return NextResponse.json({ error: 'Password must be at least 6 characters' }, { status: 400 });
      }

      const syntheticEmail = riderUsernameToSyntheticEmail(cleanUsername);
      const adminClient = createServerAdminClient();

      let createdAuthUserId: string | null = null;

      try {
        // Step 1: Create Supabase Auth User with auto-confirm
        const { data: authData, error: authError } = await adminClient.auth.admin.createUser({
          email: syntheticEmail,
          password,
          email_confirm: true,
          user_metadata: { full_name: fullName.trim() },
        });

        if (authError || !authData.user) {
          logger.error('ADMIN_CREATE_RIDER_AUTH_FAILED', authError?.message || 'Failed to create auth user');
          return NextResponse.json({ error: authError?.message || 'Failed to create rider auth account' }, { status: 400 });
        }

        createdAuthUserId = authData.user.id;

        const { data: createdRiderId, error: provisionError } = await adminClient.rpc('provision_rider_profile', {
          p_user_id: createdAuthUserId,
          p_username: cleanUsername,
          p_full_name: fullName.trim(),
          p_phone: `+91-${cleanPhone}`,
          p_vehicle_info: vehicleInfo ? sanitizeInput(vehicleInfo) : 'Hero Splendor',
        });
        if (provisionError || !createdRiderId) {
          const rejected = ['22023', '23503', '23505', '23514', 'PGRST202'].includes(provisionError?.code ?? '');
          if (rejected) {
            const { error: cleanupError } = await adminClient.auth.admin.deleteUser(createdAuthUserId);
            if (cleanupError) {
              logger.error('ADMIN_RIDER_CLEANUP_FAILED', 'Could not remove unprovisioned Auth user', {
                userId: createdAuthUserId,
              });
            }
          } else {
            // A connection failure can hide a committed write. Keep the account for reconciliation.
            logger.error('ADMIN_RIDER_PROVISION_UNCERTAIN', 'Rider provisioning requires reconciliation', {
              userId: createdAuthUserId,
            });
          }
          return NextResponse.json({ error: 'Could not confirm rider provisioning' }, { status: 503 });
        }

        logger.info('ADMIN_RIDER_CREATED', `Created rider ${cleanUsername} (${createdRiderId})`);

        return NextResponse.json({
          success: true,
          rider: {
            id: createdRiderId,
            username: cleanUsername,
            fullName: fullName.trim(),
            phone: `+91-${cleanPhone}`,
          },
        });
      } catch (err: any) {
        logger.error('ADMIN_RIDER_PROVISION_FAILED', 'Rider provisioning failed', { userId: createdAuthUserId });
        return NextResponse.json({ error: 'Could not confirm rider provisioning' }, { status: 503 });
      }
    }

    // -------------------------------------------------------------------------
    // m) TOGGLE_RIDER_ACTIVE
    // -------------------------------------------------------------------------
    if (action === 'TOGGLE_RIDER_ACTIVE') {
      const { riderId, isActive } = body;
      if (!riderId || typeof isActive !== 'boolean') {
        return NextResponse.json({ error: 'riderId and isActive boolean required' }, { status: 400 });
      }

      const { error } = await sessionDb
        .from('riders')
        .update({ is_active: isActive, updated_at: new Date().toISOString() })
        .eq('id', riderId);

      if (error) throw error;

      return NextResponse.json({ success: true, riderId, isActive });
    }

    // -------------------------------------------------------------------------
    // n) RESET_RIDER_PASSWORD
    // -------------------------------------------------------------------------
    if (action === 'RESET_RIDER_PASSWORD') {
      const { riderId, newPassword } = body;
      if (!riderId || !newPassword || typeof newPassword !== 'string' || newPassword.length < 6) {
        return NextResponse.json({ error: 'riderId and newPassword (min 6 chars) required' }, { status: 400 });
      }

      // Fetch rider's auth user_id
      const { data: riderRow } = await sessionDb
        .from('riders')
        .select('user_id, username')
        .eq('id', riderId)
        .single();

      if (!riderRow || !riderRow.user_id) {
        return NextResponse.json({ error: 'Rider account not found' }, { status: 404 });
      }

      const adminClient = createServerAdminClient();
      const { error: resetErr } = await adminClient.auth.admin.updateUserById(riderRow.user_id, {
        password: newPassword,
      });

      if (resetErr) {
        return NextResponse.json({ error: resetErr.message }, { status: 400 });
      }

      logger.info('ADMIN_RESET_RIDER_PW', `Admin reset password for rider ${riderRow.username}`);
      return NextResponse.json({ success: true, riderId });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: any) {
    logger.error('ADMIN_PATCH_FAILED', 'Failed to process admin action', { error: err.message });
    return NextResponse.json({ error: 'Operation failed' }, { status: 500 });
  }
}

// POST /api/admin: Gayoo POS CSV Bulk Sync Engine
export async function POST(req: NextRequest) {
  // 1. Enforce admin role authentication
  const auth = await requireAdmin(req);
  if (auth instanceof NextResponse) {
    return auth;
  }
  const sessionDb = auth.supabase;

  try {
    const body = await readRequestJson(req);
    if (body instanceof NextResponse) return body;
    const parsed = CsvBodySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Expected 1–500 valid inventory rows' }, { status: 400 });
    }
    let updatedCount = 0;
    let autoDisabledCount = 0;
    let skippedCount = 0;
    let failedCount = 0;

    for (const row of parsed.data) {
      const lookup = sessionDb.from('products').select('id');
      const { data: byId, error: idError } = await lookup.eq('id', row.itemNameOrId).maybeSingle();
      if (idError) {
        failedCount++;
        continue;
      }
      let product = byId;
      if (!product && !row.itemNameOrId.includes('*')) {
        const literal = row.itemNameOrId.replace(/[\\%_]/g, '\\$&');
        const { data: matches, error: nameError } = await sessionDb.from('products').select('id')
          .ilike('name_en', '%' + literal + '%').limit(2);
        if (nameError) {
          failedCount++;
          continue;
        }
        if (matches?.length === 1) product = matches[0];
      }

      if (!product) {
        skippedCount++;
        continue;
      }

      const { data: rawVariants, error: variantError } = await sessionDb.from('product_variants')
        .select('id, label, stock_qty').eq('product_id', product.id);
      if (variantError) {
        failedCount++;
        continue;
      }

      const variants: Pick<Tables<'product_variants'>, 'id' | 'label' | 'stock_qty'>[] = rawVariants || [];
      const label = row.variantLabel?.toLowerCase();
      const candidates = label ? variants?.filter((variant) => variant.label.toLowerCase() === label) : variants;
      if (candidates?.length !== 1) {
        skippedCount++;
        continue;
      }
      const target = candidates[0];
      const changes = {
        ...(row.price !== undefined ? { price: row.price } : {}),
        ...(row.mrp !== undefined ? { mrp: row.mrp } : {}),
        ...(row.stockQty !== undefined ? { stock_qty: row.stockQty } : {}),
      };
      if (Object.keys(changes).length > 0) {
        const { data: available, error } = await sessionDb.rpc('admin_write_inventory', {
          p_product_id: product.id, p_variant_id: target.id, p_changes: changes,
        });
        if (error) failedCount++;
        else {
          updatedCount++;
          if (row.stockQty !== undefined && available === false) autoDisabledCount++;
        }
      }
    }

    if (updatedCount > 0) {
      const { error } = await sessionDb.rpc('admin_record_action', { p_action: 'CSV_INVENTORY_SYNC' });
      if (error) logger.warn('ADMIN_SYNC_AUDIT_FAILED', 'Inventory saved without a batch action entry', { code: error.code });
    }

    logger.info('GAYOO_SYNC_COMPLETED', `Gayoo POS CSV synced: ${updatedCount} updated, ${autoDisabledCount} auto-disabled`, {
      updatedCount,
      autoDisabledCount,
    });

    return NextResponse.json({
      success: failedCount === 0,
      updatedCount,
      autoDisabledCount,
      skippedCount,
      failedCount,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    logger.error('GAYOO_SYNC_FAILED', 'Failed to execute Gayoo CSV sync', { error: err.message });
    return NextResponse.json({ error: 'CSV sync failed' }, { status: 500 });
  }
}
