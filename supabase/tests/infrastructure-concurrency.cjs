const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');

const url = new URL(process.env.AMMAN_DB_TEST_URL || 'postgresql://postgres@127.0.0.1:55439/amman_fresh');
assert.equal(url.protocol, 'postgresql:');
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/amman_(fresh|upgrade)(_[a-z0-9]+)?$/);
assert.equal(url.search, '');

async function run() {
  const clients = Array.from({ length: 3 }, () => new Client({ connectionString: url.href, statement_timeout: 8000 }));
  const [observer, first, second] = clients;
  const prefix = randomUUID();
  const category = prefix + '-category';
  const order = prefix + '-order';
  const dispatchOrder = prefix + '-dispatch';
  const admin = randomUUID();
  const rider = randomUUID();
  const riderProfile = randomUUID();
  const state = async () => (await observer.query('SELECT * FROM public.storefront_catalog_state()')).rows[0];
  const insertCategory = (client) => client.query(
    `INSERT INTO public.categories (id,name_en,name_ta,image) VALUES ($1,'Fixture Rice','Rice','')`, [category],
  );
  try {
    await Promise.all(clients.map((client) => client.connect()));
    await observer.query('SET ROLE anon');
    const before = await state();
    await first.query('BEGIN');
    await insertCategory(first);
    assert.deepEqual(await state(), before, 'uncommitted writes must not invalidate a public snapshot');
    await first.query('ROLLBACK');
    assert.deepEqual(await state(), before, 'rolled-back changes keep the active revision');

    await first.query('BEGIN');
    await insertCategory(first);
    const products = ['a', 'b'].map((suffix) => `${prefix}-${suffix}`);
    for (const product of products) {
      await first.query(`INSERT INTO public.products (id,category_id,name_en,name_ta,image) VALUES ($1,$2,'Fixture product','Rice','')`, [product, category]);
      await first.query(`INSERT INTO public.product_variants (product_id,label,price,mrp,stock_qty) VALUES ($1,'1 kg',75,80,10)`, [product]);
    }
    await first.query('COMMIT');
    const committed = await state();
    assert.notEqual(committed.revision, before.revision);
    const updateStock = (client, product) => client.query(`UPDATE public.product_variants SET stock_qty = 9 WHERE product_id = $1`, [product]);
    await Promise.all([first.query('BEGIN'), second.query('BEGIN')]);
    await Promise.all([updateStock(first, products[0]), updateStock(second, products[1])]);
    await Promise.all([first.query('COMMIT'), second.query('COMMIT')]);
    const { rows: [{ snapshot }] } = await observer.query('SELECT public.storefront_catalog_snapshot() AS snapshot');
    assert.notEqual(snapshot.revision, committed.revision);
    assert.equal(snapshot.revision, (await state()).revision);
    for (const product of products) {
      assert.equal(snapshot.products.find((entry) => entry.id === product).product_variants[0].stock_qty, 9);
    }
    await assert.rejects(observer.query('SELECT * FROM private.storefront_catalog_revision'), { code: '42501' });
    await observer.query('RESET ROLE');

    await observer.query(`INSERT INTO auth.users (id, email) VALUES ($1,$3),($2,$4)`, [admin, rider, `${admin}@example.invalid`, `${rider}@example.invalid`]);
    await observer.query(`UPDATE public.user_roles SET role = 'admin' WHERE user_id = $1`, [admin]);
    await observer.query(`UPDATE public.user_roles SET role = 'rider' WHERE user_id = $1`, [rider]);
    await observer.query(`INSERT INTO public.riders (id,user_id,username,full_name,phone) VALUES ($1,$2,$3,'Fixture rider','6000000009')`, [riderProfile, rider, `fixture_${prefix.slice(0, 12)}`]);
    await observer.query(`INSERT INTO public.orders (id,phone,address,subtotal,total,payment_method) VALUES ($1,'6000000000','Fixture address',75,75,'cod'),($2,'6000000000','Fixture address',75,75,'cod')`, [order, dispatchOrder]);
    for (const client of [first, second]) {
      await client.query('SET ROLE authenticated');
      await client.query(`SELECT set_config('request.jwt.claim.sub', $1, false)`, [admin]);
    }

    const firstVariant = (await observer.query(
      'SELECT id FROM public.product_variants WHERE product_id = $1', [products[0]],
    )).rows[0].id;
    const secondVariant = randomUUID();
    await observer.query(
      "INSERT INTO public.product_variants (id,product_id,label,price,mrp,stock_qty) VALUES ($1,$2,'2 kg',140,150,0)",
      [secondVariant, products[0]],
    );
    await first.query('BEGIN');
    const depletion = await first.query(
      'SELECT public.admin_write_inventory($1,$2,$3) AS available',
      [products[0], firstVariant, { stock_qty: 3 }],
    );
    assert.equal(depletion.rows[0].available, false);
    const restock = second.query(
      'SELECT public.admin_write_inventory($1,$2,$3) AS available',
      [products[0], secondVariant, { stock_qty: 8 }],
    );
    await first.query('COMMIT');
    assert.equal((await restock).rows[0].available, true);
    const { rows: [availability] } = await observer.query(
      'SELECT in_stock FROM public.products WHERE id = $1', [products[0]],
    );
    assert.equal(availability.in_stock, true);

    const results = await Promise.allSettled([
      first.query('SELECT public.admin_transition_order($1,4,0,NULL,$2)', [order, 'Fixture cancellation']),
      second.query('SELECT public.admin_assign_rider($1,$2)', [order, riderProfile]),
    ]);
    assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(results.find((result) => result.status === 'rejected').reason.code, '40001');
    const { rows: [final] } = await observer.query('SELECT status,assigned_rider_id,cancel_reason FROM public.orders WHERE id = $1', [order]);
    if (final.status === 4) {
      assert.equal(final.assigned_rider_id, null);
      assert.equal(final.cancel_reason, 'Fixture cancellation');
    } else {
      assert.equal(final.status, 1);
      assert.equal(final.assigned_rider_id, riderProfile);
    }
    await first.query('SELECT public.admin_assign_rider($1,$2)', [dispatchOrder, riderProfile]);
    await first.query('SELECT public.admin_transition_order($1,2,1)', [dispatchOrder]);
    await assert.rejects(second.query('SELECT public.admin_transition_order($1,4,1)', [dispatchOrder]), { code: '40001' });
    await first.query('SELECT public.admin_transition_order($1,3,2)', [dispatchOrder]);
    await assert.rejects(second.query('SELECT public.admin_assign_rider($1,$2)', [dispatchOrder, riderProfile]), { code: '40001' });
    console.log(`${url.pathname.slice(1)}: committed and rolled-back revisions, concurrent stock, dispatch/cancel race and terminal state passed`);
  } finally {
    await Promise.allSettled(clients.map((client) => client.end()));
  }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
