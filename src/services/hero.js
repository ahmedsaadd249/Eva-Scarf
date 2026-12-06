// The home page slideshows, one per kind (tarhas and thobes). The owner picks their photos in Dashboard →
// Slider: up to HERO_PHOTOS products per kind, in order. Each slide is a product (its main photo; tapping it
// adds the product to the cart). Picks that can't be shown any more (hidden, archived, no photo, other kind)
// are skipped, and empty places are filled with the kind's newest products, so a slideshow is always full.
import { PRODUCT_KINDS, DEFAULT_PRODUCT_KIND, STORE_PRODUCT_LIMIT } from '../config/constants.js';
import { getProductsByIds, listProducts } from './products.js';
import { getSetting, setSetting } from './settings.js';

export const HERO_PHOTOS = 3;
const NEWEST_LOOKED_AT = 12; // newest products looked at to find enough with a photo

const settingKey = (kind) => `hero_${kind}`;

/** Can this product be a slide in this kind's slideshow? */
const canShow = (p, kind) => Boolean(p && p.kind === kind && p.is_active && !p.is_archived && p.image);

/** The owner's picks for a kind: product ids in order (an empty list = only the newest). */
export async function getHeroPicks(kind) {
  try {
    const ids = JSON.parse((await getSetting(settingKey(kind))) || '[]');
    return Array.isArray(ids) ? ids.map(Number).filter(Number.isSafeInteger).slice(0, HERO_PHOTOS) : [];
  } catch {
    return [];
  }
}

export async function saveHeroPicks(kind, ids) {
  await setSetting(settingKey(kind), JSON.stringify(ids.slice(0, HERO_PHOTOS)));
}

/** Products that can be picked for a kind's slideshow: visible, with a photo, newest first. */
export async function slideCandidates(kind) {
  return (await listProducts({ kind, sort: 'newest', limit: STORE_PRODUCT_LIMIT })).filter((p) => p.image);
}

/** A kind's slides: the picks that can still be shown, then the newest others, HERO_PHOTOS at most. */
async function slidesFor(kind, newest) {
  const picks = await getHeroPicks(kind);
  const byId = new Map((picks.length ? await getProductsByIds(picks) : []).map((p) => [p.id, p]));
  const picked = picks.map((id) => byId.get(id)).filter((p) => canShow(p, kind));
  const pickedIds = new Set(picked.map((p) => p.id));
  return [...picked, ...newest.filter((p) => !pickedIds.has(p.id))].slice(0, HERO_PHOTOS);
}

/**
 * Everything the home page needs: each kind's slides, and which kind opens first: the one with the product
 * added most recently (whatever the picks), so new arrivals come first.
 */
export async function homeSlideshows() {
  const slides = {};
  let openKind = DEFAULT_PRODUCT_KIND;
  let newestTime = -Infinity;
  for (const kind of PRODUCT_KINDS) {
    const newest = (await listProducts({ kind, sort: 'newest', limit: NEWEST_LOOKED_AT })).filter((p) => p.image);
    slides[kind] = await slidesFor(kind, newest);
    const time = newest[0] ? new Date(newest[0].created_at).getTime() : -Infinity;
    if (time > newestTime) [openKind, newestTime] = [kind, time];
  }
  return { slides, openKind };
}
