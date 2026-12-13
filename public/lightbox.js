'use strict';
// Photo viewer shared by the citizen pages and the staff page: tap or click any photo thumbnail to see it
// large in the middle of the screen. Arrows (or swipe) move between photos of the same group; Esc,
// the close button or a tap outside the photo closes it. No dependencies.
(function () {
  const css = `
  .thumb img { cursor: zoom-in; }
  .lb { position: fixed; inset: 0; z-index: 1000; display: grid; place-items: center; background: rgba(8, 20, 36, .86); padding: clamp(12px, 3vw, 40px); animation: lbIn .18s ease-out; }
  .lb[hidden] { display: none; }
  .lb-fig { margin: 0; display: grid; gap: 10px; justify-items: center; max-width: min(1100px, 94vw); }
  .lb-img { max-width: min(1100px, 94vw); max-height: 82vh; width: auto; height: auto; border-radius: 12px; background: #fff; box-shadow: 0 24px 60px -20px rgba(0, 0, 0, .7); object-fit: contain; }
  .lb-cap { color: #e6edf5; font: 600 .95rem/1.4 system-ui, sans-serif; }
  .lb-btn { position: fixed; width: 48px; height: 48px; border-radius: 50%; border: 0; background: rgba(255, 255, 255, .92); color: #0e2a47; font: 800 1.4rem/1 system-ui, sans-serif; display: grid; place-items: center; cursor: pointer; }
  .lb-btn:hover { background: #fff; }
  .lb-btn:focus-visible { outline: 3px solid #e2731b; outline-offset: 3px; }
  .lb-close { top: 16px; right: 16px; }
  .lb-prev { left: 16px; top: 50%; transform: translateY(-50%); }
  .lb-next { right: 16px; top: 50%; transform: translateY(-50%); }
  @keyframes lbIn { from { opacity: 0; } to { opacity: 1; } }
  @media (max-width: 600px) { .lb-prev, .lb-next { top: auto; bottom: 16px; transform: none; } .lb-img { max-height: 74vh; } }
  @media (prefers-reduced-motion: reduce) { .lb { animation: none; } }`;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);

  const box = document.createElement('div');
  box.className = 'lb'; box.hidden = true;
  box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photo');
  box.innerHTML = '<figure class="lb-fig"><img class="lb-img" alt=""><figcaption class="lb-cap"></figcaption></figure>' +
    '<button class="lb-btn lb-close" type="button" aria-label="Close photo">×</button>' +
    '<button class="lb-btn lb-prev" type="button" aria-label="Previous photo">‹</button>' +
    '<button class="lb-btn lb-next" type="button" aria-label="Next photo">›</button>';
  document.body.appendChild(box);
  const img = box.querySelector('.lb-img'), cap = box.querySelector('.lb-cap');
  const prev = box.querySelector('.lb-prev'), next = box.querySelector('.lb-next');
  let list = [], at = 0, back = null;

  // Fit the photo to the screen: large photos shrink, small ones grow (up to 3x) so they are easy to see.
  function fit() {
    const nw = img.naturalWidth, nh = img.naturalHeight;
    if (!nw || !nh) { img.style.width = img.style.height = ''; return; }
    const maxW = Math.min(1100, window.innerWidth * 0.94), maxH = window.innerHeight * (window.innerWidth <= 600 ? 0.74 : 0.82);
    const s = Math.min(maxW / nw, maxH / nh, 3);
    img.style.width = Math.round(nw * s) + 'px'; img.style.height = Math.round(nh * s) + 'px';
  }
  img.addEventListener('load', fit);
  window.addEventListener('resize', () => { if (!box.hidden) fit(); });
  function render() {
    img.style.width = img.style.height = '';
    img.src = list[at].src;
    if (img.complete) fit();
    img.alt = list[at].alt || 'Photo';
    cap.textContent = list.length > 1 ? 'Photo ' + (at + 1) + ' of ' + list.length : '';
    prev.hidden = next.hidden = list.length < 2;
  }
  function open(group, i, from) {
    list = group; at = i; back = from;
    render();
    box.hidden = false;
    document.documentElement.style.overflow = 'hidden';
    box.querySelector('.lb-close').focus();
  }
  function close() {
    box.hidden = true;
    img.removeAttribute('src');
    document.documentElement.style.overflow = '';
    if (back && back.focus) back.focus();
  }
  const step = (d) => { if (list.length > 1) { at = (at + d + list.length) % list.length; render(); } };

  // Any photo inside a .thumb opens the viewer; its group is the other thumbnails next to it.
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('.thumb img, a.thumb');
    if (!t || box.contains(t)) return;
    const pic = t.tagName === 'IMG' ? t : t.querySelector('img');
    if (!pic || !pic.src) return;
    e.preventDefault(); e.stopPropagation();
    const group = [...pic.closest('.thumb').parentElement.querySelectorAll('.thumb img')].filter((x) => x.src);
    open(group, Math.max(0, group.indexOf(pic)), pic.closest('.thumb'));
  }, true);
  box.addEventListener('click', (e) => { if (e.target === box || e.target.classList.contains('lb-fig')) close(); });
  box.querySelector('.lb-close').addEventListener('click', close);
  prev.addEventListener('click', () => step(-1));
  next.addEventListener('click', () => step(1));
  document.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowLeft') step(-1);
    else if (e.key === 'ArrowRight') step(1);
    else if (e.key === 'Tab') { // keep focus inside the viewer
      const f = [...box.querySelectorAll('button:not([hidden])')];
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  });
  let x0 = null; // swipe left/right on phones
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) step(dx < 0 ? 1 : -1); x0 = null; });
})();
