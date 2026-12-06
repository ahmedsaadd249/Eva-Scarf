// The home page slideshows and Dashboard → Slider: the owner's picks, automatic filling and checks.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = '';
process.env.PGLITE_DIR = 'memory://hero-slider-test';
process.env.SMTP_HOST = '';
process.env.BREVO_API_KEY = '';
const { closeDb, get, run } = await import('../src/lib/db.js');
const { homeSlideshows, saveHeroPicks, getHeroPicks, slideCandidates } = await import('../src/services/hero.js');
const { validateSliderPicks } = await import('../src/validators/slider.js');
const { setSetting } = await import('../src/services/settings.js');

const ids = {};
// Created one after another, so each is newer than the one before.
async function product(key, kind, { photo = true, active = 1, minutesAgo }) {
  const row = await get(`INSERT INTO products (slug, kind, price, stock, is_active, created_at)
                         VALUES (?, ?, 10000, 5, ?, now() - (? || ' minutes')::interval) RETURNING id`, [key, kind, active, String(minutesAgo)]);
  if (photo) await run('INSERT INTO product_images (product_id, path, sort_order) VALUES (?, ?, 0)', [row.id, `/samples/${key}.jpg`]);
  ids[key] = row.id;
}

before(async () => {
  await product('tarha-a', 'tarha', { minutesAgo: 60 }); // oldest
  await product('tarha-b', 'tarha', { minutesAgo: 50 });
  await product('tarha-c', 'tarha', { minutesAgo: 40 });
  await product('tarha-d', 'tarha', { minutesAgo: 30 }); // newest tarha
  await product('tarha-hidden', 'tarha', { minutesAgo: 20, active: 0 });
  await product('tarha-no-photo', 'tarha', { minutesAgo: 15, photo: false });
  await product('thobe-a', 'thobe', { minutesAgo: 10 }); // newest of all
});
beforeEach(async () => {
  await saveHeroPicks('tarha', []);
  await saveHeroPicks('thobe', []);
});
after(() => closeDb());

const slugs = (list) => list.map((p) => p.slug);

test('with no picks, each slideshow shows its kind\'s three newest products with a photo', async () => {
  const { slides } = await homeSlideshows();
  assert.deepEqual(slugs(slides.tarha), ['tarha-d', 'tarha-c', 'tarha-b']);
  assert.deepEqual(slugs(slides.thobe), ['thobe-a']);
});

test('the home page opens on the kind with the newest product, whatever the picks', async () => {
  await saveHeroPicks('tarha', [ids['tarha-a']]);
  assert.equal((await homeSlideshows()).openKind, 'thobe');
});

test('picks come first, in the owner\'s order; empty places are filled with the newest others', async () => {
  await saveHeroPicks('tarha', [ids['tarha-a'], ids['tarha-c']]);
  assert.deepEqual(slugs((await homeSlideshows()).slides.tarha), ['tarha-a', 'tarha-c', 'tarha-d']);
  await saveHeroPicks('tarha', [ids['tarha-b'], ids['tarha-a'], ids['tarha-d']]);
  assert.deepEqual(slugs((await homeSlideshows()).slides.tarha), ['tarha-b', 'tarha-a', 'tarha-d']);
});

test('a pick that can no longer be shown is skipped (hidden, no photo, other kind, deleted)', async () => {
  await saveHeroPicks('tarha', [ids['tarha-hidden'], ids['tarha-no-photo'], ids['thobe-a']]);
  assert.deepEqual(slugs((await homeSlideshows()).slides.tarha), ['tarha-d', 'tarha-c', 'tarha-b']);
  await saveHeroPicks('tarha', [999999, ids['tarha-a']]);
  assert.deepEqual(slugs((await homeSlideshows()).slides.tarha), ['tarha-a', 'tarha-d', 'tarha-c']);
});

test('a broken saved value counts as no picks', async () => {
  await setSetting('hero_tarha', 'not json');
  assert.deepEqual(await getHeroPicks('tarha'), []);
  await setSetting('hero_tarha', '{"a":1}');
  assert.deepEqual(await getHeroPicks('tarha'), []);
  assert.deepEqual(slugs((await homeSlideshows()).slides.tarha), ['tarha-d', 'tarha-c', 'tarha-b']);
});

test('the menus list only visible products of the kind that have a photo, newest first', async () => {
  assert.deepEqual(slugs(await slideCandidates('tarha')), ['tarha-d', 'tarha-c', 'tarha-b', 'tarha-a']);
  assert.deepEqual(slugs(await slideCandidates('thobe')), ['thobe-a']);
});

test('the form accepts listed products in order, leaves "automatic" places out, refuses the rest', async () => {
  const candidates = await slideCandidates('tarha');
  const ok = validateSliderPicks('tarha', { tarha_1: String(ids['tarha-b']), tarha_2: '', tarha_3: String(ids['tarha-a']) }, candidates);
  assert.deepEqual(ok.ids, [ids['tarha-b'], ids['tarha-a']]);
  assert.deepEqual(ok.errors, {});

  const bad = validateSliderPicks('tarha', {
    tarha_1: String(ids['tarha-hidden']), // not visible
    tarha_2: String(ids['thobe-a']), // the other kind
    tarha_3: "1 OR 1=1",
  }, candidates);
  assert.deepEqual(bad.ids, []);
  assert.deepEqual(Object.keys(bad.errors).sort(), ['tarha_1', 'tarha_2', 'tarha_3']);

  const twice = validateSliderPicks('tarha', { tarha_1: String(ids['tarha-a']), tarha_2: String(ids['tarha-a']) }, candidates);
  assert.deepEqual(twice.ids, [ids['tarha-a']]);
  assert.equal(twice.errors.tarha_2, 'admin.slider_error_twice');
});
