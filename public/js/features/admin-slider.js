// Dashboard → Slider (views/admin/slider.ejs): the small photo next to each place follows the product chosen
// in its menu ("automatic" shows none until saved).
export function initAdminSlider(form) {
  form.addEventListener('change', (e) => {
    const menu = e.target.closest('select[data-slot]');
    if (!menu) return;
    const preview = form.querySelector(`[data-slot-preview="${menu.dataset.slot}"]`);
    const image = menu.selectedOptions[0]?.dataset.image || '';
    if (!preview) return;
    preview.classList.toggle('hidden', !image);
    if (image) preview.src = image;
    else preview.removeAttribute('src');
  });
}
