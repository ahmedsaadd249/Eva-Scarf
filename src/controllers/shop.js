// The public store: home, the lists of tarhas and thobes, one product, and the files search engines read.
import { config } from '../config/index.js';
import { DEFAULT_PRODUCT_KIND, PRODUCT_KINDS, SITEMAP_PRODUCT_LIMIT } from '../config/constants.js';
import {
  getProductImages, getVisibleProductBySlug, listProducts, productName, SORT_KEYS,
} from '../services/products.js';
import { listTestimonials } from '../services/ratings.js';
import { searchText } from '../utils/form.js';
import { xmlEscape } from '../utils/xml.js';

const HERO_PHOTOS = 3;
const HERO_CANDIDATES = 12; // newest products (both kinds) looked at to find three with a photo
const RELATED_SHOWN = 4;
const HERO_PREVIEWS = ['1', '2', '3'];

/** The kind whose newest product (with a photo) was added last: new arrivals open first. */
function newestKind(heroByKind) {
  let best = DEFAULT_PRODUCT_KIND;
  let bestTime = -Infinity;
  for (const kind of PRODUCT_KINDS) {
    const first = heroByKind[kind][0];
    const time = first ? new Date(first.created_at).getTime() : -Infinity;
    if (time > bestTime) [best, bestTime] = [kind, time];
  }
  return best;
}

export async function home(req, res) {
  // Real customer ratings only; the section stays hidden until there are some.
  const testimonials = await listTestimonials();
  // One slideshow per kind: its newest products that have a photo (a text hero for a kind with none). The bar
  // above switches between them; ?kind= picks one (the bar's links without the script), otherwise the kind
  // added most recently opens first.
  const heroByKind = {};
  for (const kind of PRODUCT_KINDS) {
    heroByKind[kind] = (await listProducts({ kind, sort: 'newest', limit: HERO_CANDIDATES })).filter((p) => p.image).slice(0, HERO_PHOTOS);
  }
  const heroKind = PRODUCT_KINDS.includes(req.query.kind) ? req.query.kind : newestKind(heroByKind);
  // Photo hero preview: ?hero=1 (slow zoom), 2 (slideshow), 3 (moving strip).
  const hero = HERO_PREVIEWS.includes(req.query.hero) ? Number(req.query.hero) : 0;
  res.page('shop/home', { title: null, testimonials, hero, heroByKind, heroKind });
}

/**
 * The store list. The bar at the top switches between tarhas and thobes (?kind=). Without a kind the list
 * shows tarhas, so old links keep working, except a search, which looks through both.
 */
export async function list(req, res) {
  const sort = SORT_KEYS.includes(req.query.sort) ? req.query.sort : 'featured';
  const search = searchText(req.query.q);
  const asked = PRODUCT_KINDS.includes(req.query.kind) ? req.query.kind : null;
  const kind = asked ?? (search ? null : DEFAULT_PRODUCT_KIND); // null = both kinds
  const products = await listProducts({ kind: kind ?? undefined, sort, search: search || undefined });
  const { t } = res.locals;
  const title = search ? t('shop.search_title', { q: search }) : t(`shop.title.${kind}`);
  res.page('shop/list', { title, products, sort, search, kind });
}

/** Old search links lead to the list with the same search. */
export function searchRedirect(req, res) {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const kind = PRODUCT_KINDS.includes(req.query.kind) ? req.query.kind : '';
  const query = [q && 'q=' + encodeURIComponent(q), kind && 'kind=' + kind].filter(Boolean).join('&');
  res.redirect('/shop' + (query ? '?' + query : ''));
}

export async function product(req, res, next) {
  const item = await getVisibleProductBySlug(req.params.slug);
  if (!item) return next();
  const images = await getProductImages(item.id);
  // More of the same kind: other tarhas under a tarha, other thobes under a thobe.
  const related = (await listProducts({ kind: item.kind, limit: RELATED_SHOWN + 1 })).filter((p) => p.id !== item.id).slice(0, RELATED_SHOWN);
  res.page('shop/product', { title: productName(item, req.lang) || null, product: item, images, related });
}

/** The owner's privacy policy, in the reader's language. */
export function privacy(req, res) {
  res.page('shop/privacy', { title: res.locals.t('privacy.title') });
}

const NOT_FOR_SEARCH_ENGINES = ['/admin', '/account', '/cart', '/checkout', '/api/', '/rate/', '/lang/'];

export function robots(req, res) {
  res.type('text/plain').send([
    'User-agent: *',
    ...NOT_FOR_SEARCH_ENGINES.map((p) => `Disallow: ${p}`),
    '',
    `Sitemap: ${config.baseUrl}/sitemap.xml`,
    '',
  ].join('\n'));
}

/** The public pages, kept up to date with the products. */
export async function sitemap(req, res) {
  const products = await listProducts({ limit: SITEMAP_PRODUCT_LIMIT });
  const paths = ['/', '/shop', ...PRODUCT_KINDS.filter((k) => k !== DEFAULT_PRODUCT_KIND).map((k) => `/shop?kind=${k}`), '/privacy-policy', ...products.map((p) => `/product/${encodeURIComponent(p.slug)}`)];
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `  <url><loc>${xmlEscape(config.baseUrl + p)}</loc></url>`).join('\n')}
</urlset>
`);
}
