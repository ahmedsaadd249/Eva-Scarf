// Dashboard → Slider: which products' photos the home page's slideshows show (one slideshow per kind).
import { PRODUCT_KINDS } from '../../config/constants.js';
import {
  getHeroPicks, HERO_PHOTOS, homeSlideshows, saveHeroPicks, slideCandidates,
} from '../../services/hero.js';
import { hasErrors } from '../../utils/form.js';
import { validateSliderPicks } from '../../validators/slider.js';
import { adminPage } from './render.js';

const SLIDER = '/admin/slider';

async function sliderPage(res, locals = {}) {
  const candidates = {};
  const values = {};
  for (const kind of PRODUCT_KINDS) {
    candidates[kind] = await slideCandidates(kind);
    const picks = await getHeroPicks(kind);
    values[kind] = Array.from({ length: HERO_PHOTOS }, (_, i) => (picks[i] ? String(picks[i]) : ''));
  }
  const { slides } = await homeSlideshows(); // what the home page shows right now
  adminPage(res, 'slider', {
    title: res.locals.t('admin.slider'),
    kinds: PRODUCT_KINDS,
    places: HERO_PHOTOS,
    candidates,
    values,
    slides,
    errors: {},
    ...locals,
  });
}

export const show = (req, res) => sliderPage(res);

/** Saves both slideshows at once; nothing is saved if a choice is wrong. */
export async function save(req, res) {
  const picks = {};
  const values = {};
  const errors = {};
  for (const kind of PRODUCT_KINDS) {
    const result = validateSliderPicks(kind, req.body, await slideCandidates(kind));
    picks[kind] = result.ids;
    values[kind] = result.values;
    Object.assign(errors, result.errors);
  }
  if (hasErrors(errors)) return sliderPage(res.status(422), { values, errors });
  for (const kind of PRODUCT_KINDS) await saveHeroPicks(kind, picks[kind]);
  req.flash('success', 'admin.slider_saved');
  res.redirect(SLIDER);
}
