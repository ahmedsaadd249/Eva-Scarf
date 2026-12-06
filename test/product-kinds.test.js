// Two kinds of product: tarhas (طرح) and thobes (توب). Lists, labels, the product form and orders.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

// A throwaway in-memory Postgres; must be set before the app modules are imported.
process.env.DATABASE_URL = '';
process.env.PGLITE_DIR = 'memory://product-kinds-test';
process.env.SMTP_HOST = ''; // never send real email from a test, whatever .env holds
process.env.BREVO_API_KEY = '';
const { closeDb, get } = await import('../src/lib/db.js');
const { DEFAULT_PRODUCT_KIND, PRODUCT_KINDS, productKind } = await import('../src/config/constants.js');
const { listProducts, productLabel, kindLabel, slugify } = await import('../src/services/products.js');
const { createProduct, listProductsForOwner } = await import('../src/services/product-admin.js');
const { validateProduct } = await import('../src/validators/product.js');
const { placeOrder, getOrder } = await import('../src/services/orders.js');

let tarhaId;
let thobeId;
let user;

const form = (overrides = {}) => ({ kind: 'thobe', name_ar: '', name_en: '', price: '450', discount_percent: '0', stock: '3', is_active: '1', ...overrides });

before(async () => {
  ({ id: tarhaId } = await get(`INSERT INTO products (slug, name_ar, name_en, price, stock)
                                VALUES ('blue-tarha', 'طرحة زرقاء', 'Blue tarha', 30000, 5) RETURNING id`));
  const { values } = validateProduct(form());
  thobeId = await createProduct(values, []); // unnamed on purpose: names are optional
  const zone = await get("SELECT * FROM zones WHERE name_en = 'Mohandessin'");
  user = await get(`INSERT INTO users (email, password_hash, full_name, phone_primary, phone_secondary, zone_id, street, building_no, apartment_no)
                    VALUES ('k@example.com', 'x', 'Kind Tester', '0912345678', '0101234567', ?, 'Street 1', '1', '1') RETURNING *`, [zone.id]);
});
after(() => closeDb());

test('the kinds are tarha and thobe, tarha first; anything else counts as a tarha', () => {
  assert.deepEqual(PRODUCT_KINDS, ['tarha', 'thobe']);
  assert.equal(DEFAULT_PRODUCT_KIND, 'tarha');
  assert.equal(productKind('thobe'), 'thobe');
  assert.equal(productKind('dress'), 'tarha');
  assert.equal(productKind(undefined), 'tarha');
});

test('existing products are tarhas; the form saves the kind it was given', async () => {
  assert.equal((await get('SELECT kind FROM products WHERE id = ?', [tarhaId])).kind, 'tarha');
  assert.equal((await get('SELECT kind FROM products WHERE id = ?', [thobeId])).kind, 'thobe');
});

test('the store list shows one kind at a time, or both when no kind is given', async () => {
  const ids = (list) => list.map((p) => p.id).sort();
  assert.deepEqual(ids(await listProducts({ kind: 'tarha' })), [tarhaId]);
  assert.deepEqual(ids(await listProducts({ kind: 'thobe' })), [thobeId]);
  assert.deepEqual(ids(await listProducts({})), [tarhaId, thobeId].sort());
});

test('the dashboard list can show one kind or both', async () => {
  assert.deepEqual((await listProductsForOwner('all', 'thobe')).map((p) => p.id), [thobeId]);
  assert.equal((await listProductsForOwner('all')).length, 2);
});

test('an unnamed product is called after its kind, in both languages', () => {
  assert.equal(productLabel({ kind: 'thobe', name_ar: '', name_en: '' }, 'ar'), 'التوب');
  assert.equal(productLabel({ kind: 'tarha', name_ar: '', name_en: '' }, 'ar'), 'الطرحة');
  assert.equal(productLabel({ kind: 'thobe', name_ar: '', name_en: '' }, 'en'), 'this thobe');
  assert.equal(productLabel({ name_ar: '', name_en: '' }, 'ar'), 'الطرحة', 'no kind: a tarha (older rows)');
  assert.equal(productLabel({ kind: 'thobe', name_ar: 'توب أزرق', name_en: '' }, 'ar'), 'توب أزرق', 'a name wins');
  assert.equal(kindLabel('thobe', 'en'), 'this thobe');
});

test('an unnamed product gets a URL slug from its kind', async () => {
  assert.equal(slugify('', 'thobe'), 'thobe');
  assert.match((await get('SELECT slug FROM products WHERE id = ?', [thobeId])).slug, /^thobe(-\d+)?$/);
});

test('the product form accepts only the known kinds', () => {
  assert.equal(validateProduct(form({ kind: 'tarha' })).errors.kind, undefined);
  assert.equal(validateProduct(form({ kind: 'thobe' })).errors.kind, undefined);
  for (const bad of ['', 'dress', 'THOBE', "thobe'; DROP TABLE products;--", undefined]) {
    assert.equal(validateProduct(form({ kind: bad })).errors.kind, 'admin.error_kind', `kind ${JSON.stringify(bad)}`);
  }
});

test('the database itself refuses an unknown kind', async () => {
  await assert.rejects(get("INSERT INTO products (slug, kind, price) VALUES ('x', 'dress', 100) RETURNING id"));
});

test('an order keeps each item\'s kind, so an unnamed thobe is still "the thobe" later', async () => {
  const cart = { [tarhaId]: 1, [thobeId]: 1 };
  const order = await placeOrder({ user, cart, lang: 'ar', expectedTotal: undefined });
  const saved = await getOrder('id', order.id);
  const kinds = Object.fromEntries(saved.items.map((i) => [i.product_id, i.kind]));
  assert.deepEqual(kinds, { [tarhaId]: 'tarha', [thobeId]: 'thobe' });
  const thobeLine = saved.items.find((i) => i.product_id === thobeId);
  assert.equal(productLabel(thobeLine, 'ar'), 'التوب');
});
