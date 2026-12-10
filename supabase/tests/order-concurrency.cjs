const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');

// This test leaves synthetic records in a disposable, explicitly named database.
const url = new URL(process.env.AMMAN_DB_TEST_URL || 'postgresql://postgres@127.0.0.1:55440/amman_fresh');
assert.equal(url.protocol, 'postgresql:');
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/amman_(fresh|upgrade)(_[a-z0-9]+)?$/);
assert.equal(url.search, '');

async function main() {
  const clients = Array.from({ length: 3 }, () => new Client({
    connectionString: url.href, connectionTimeoutMillis: 5000,
  }));
  const [setup, first, second] = clients;
  try {
    await Promise.all(clients.map((client) => client.connect()));
    const prefix = randomUUID().slice(0, 12);
    const category = prefix + '-category';
    const product = prefix + '-product';
    const limitedProduct = prefix + '-limited';
    await setup.query('insert into categories(id,name_en,name_ta,image) values($1,$1,$1,\'\')', [category]);
    for (const id of [product, limitedProduct]) {
      await setup.query(
        'insert into products(id,category_id,name_en,name_ta,image,in_stock) values($1,$2,$1,$1,\'\',true)',
        [id, category],
      );
      await setup.query(
        'insert into product_variants(product_id,label,price,mrp,stock_qty) values($1,\'test pack\',75,80,5)',
        [id],
      );
    }
    await Promise.all([first, second].map((client) => client.query('set role service_role')));
    const place = async (client, suffix, id) => {
      const key = prefix + suffix;
      const cart = JSON.stringify([{ product_id: id, variant_label: 'test pack', quantity: 3 }]);
      const { rows } = await client.query(
        `select public.place_order_atomic($1,'Test customer','+91-6000000001','Test address',
          9.9,78.1,1,'cod','express',null,$2::jsonb) as receipt`,
        [key, cart],
      );
      return rows[0].receipt;
    };

    const [original, replay] = await Promise.all([
      place(first, '-replay', product), place(second, '-replay', product),
    ]);
    assert.deepEqual(original, replay);

    const contention = await Promise.allSettled([
      place(first, '-stock-a', limitedProduct), place(second, '-stock-b', limitedProduct),
    ]);
    assert.equal(contention.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(contention.find((result) => result.status === 'rejected').reason.code, '55000');

    const stock = await setup.query(
      'select stock_qty from product_variants where product_id in ($1,$2)', [product, limitedProduct],
    );
    assert.deepEqual(stock.rows.map((row) => row.stock_qty), [2, 2]);

    await setup.query(
      `insert into product_variants(product_id,label,price,mrp,stock_qty)
       select $1,'synthetic variant ' || n,75,80,0 from generate_series(1,600) n`, [product],
    );
    await setup.query('analyze product_variants');
    const { rows } = await setup.query(
      'explain (format json) select id from product_variants where product_id=$1 and label=$2',
      [product, 'synthetic variant 450'],
    );
    assert.match(JSON.stringify(rows[0]['QUERY PLAN']), /product_variants_product_id_label_key/);
    console.log('Concurrent replay, inventory contention and product/label index plan passed.');
  } finally {
    await Promise.all(clients.map((client) => client.end()));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
