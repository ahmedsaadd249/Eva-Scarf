// Dashboard → Slider: the photos of each home slideshow. The form has one menu per place
// (<kind>_1 … <kind>_3); '' = automatic (the newest). A product can only be picked once per slideshow.
import { HERO_PHOTOS } from '../services/hero.js';
import { toInt } from '../utils/form.js';

/**
 * `candidates`: the products that may be picked for this kind (slideCandidates). Returns { ids, values,
 * errors }: the picked ids in order, what was chosen in each place (to show the form again), and errors.
 */
export function validateSliderPicks(kind, body, candidates) {
  const allowed = new Set(candidates.map((p) => p.id));
  const values = [];
  const ids = [];
  const errors = {};
  for (let n = 1; n <= HERO_PHOTOS; n++) {
    const field = `${kind}_${n}`;
    const raw = String(body[field] ?? '').trim();
    values.push(raw);
    if (!raw) continue; // automatic
    const id = toInt(raw, 0);
    if (!allowed.has(id)) errors[field] = 'admin.slider_error_product';
    else if (ids.includes(id)) errors[field] = 'admin.slider_error_twice';
    else ids.push(id);
  }
  return { ids, values, errors };
}
