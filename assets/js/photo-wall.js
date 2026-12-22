/* Infinite draggable photo wall (Photos tab).
   Based on the React "infinite-drag-scroll" component, in plain JS. Photos sit in
   rows of equal height, each at its own natural width, so nothing is cropped. */
(async () => {
  const wall = document.getElementById('photo-wall');
  const list = JSON.parse(document.getElementById('photo-list').textContent);
  if (!wall) return;

  const WHOLE_SET = 12; // up to this many photos, every row holds all of them
  const PER_ROW = 6; // above it, the fewest photos in a row
  const TIME_CONSTANT = 200; // ms, how quickly the glide settles
  const THROW_POWER = 0.28; // how far a flick carries
  const WHEEL_SPEED = 2.7;
  const DRAG_THRESHOLD = 5; // px before a press counts as a drag, not a click
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  // Row widths depend on each photo's shape, so load the thumbnails first.
  // A file that fails to load is left out.
  const photos = (
    await Promise.all(
      list.map(
        (photo) =>
          new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve({ ...photo, ratio: img.naturalWidth / img.naturalHeight });
            img.onerror = () => resolve(null);
            img.src = photo.thumb;
          })
      )
    )
  ).filter(Boolean);
  if (!photos.length) return;

  /* ---------- Layout ---------- */

  // Each row starts after the photos that fit whole in the row above, so
  // scrolling straight down passes every photo. Dragging sideways also goes on
  // through the set.
  const makeLineup = (height, gap) => {
    const n = photos.length;
    const average = (photos.reduce((sum, p) => sum + p.ratio, 0) / n) * height + gap;
    const inView = Math.min(n, Math.max(1, Math.floor(wall.clientWidth / average)));
    const count = Math.max(2, Math.ceil(n / inView));
    const length = n <= WHOLE_SET ? n : Math.min(n, Math.max(PER_ROW, inView + 1));
    const lineup = Array.from({ length: count }, (_, r) => {
      const start = Math.round((r * n) / count);
      return Array.from({ length }, (_, k) => (start + k) % n);
    });
    // Rows that follow each other share a photo at the edge, so keep them apart
    return [...lineup.filter((_, r) => r % 2 === 0), ...lineup.filter((_, r) => r % 2)];
  };

  const plane = document.createElement('div');
  plane.className = 'photo-plane';
  wall.append(plane);

  let rows = []; // one entry per lineup row, see layout()
  let pitch = 0; // row height plus gap
  let unitH = 0; // height after which the rows repeat

  const makeTile = (photo, width, isStop) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'photo-tile';
    tile.dataset.photo = photo;
    tile.style.width = `${width}px`;
    tile.setAttribute('aria-label', `Open photo ${photo + 1} of ${photos.length}`);
    if (!isStop) tile.tabIndex = -1;
    tile.style.setProperty('--delay', `${(0.1 + Math.random() * 0.7).toFixed(2)}s`);
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.src = photos[photo].thumb;
    tile.append(img);
    return tile;
  };

  const layout = () => {
    const css = getComputedStyle(plane);
    const gap = parseFloat(css.rowGap);
    const height = parseFloat(css.gridAutoRows);
    pitch = height + gap;
    const lineup = makeLineup(height, gap);
    unitH = pitch * lineup.length;

    rows = lineup.map((members, r) => {
      const widths = members.map((i) => Math.round(photos[i].ratio * height));
      const lefts = [];
      let period = 0;
      for (const w of widths) {
        lefts.push(period);
        period += w + gap;
      }
      return { members, widths, lefts, period, shift: r % 2 ? -height / 3 : 0 };
    });

    // One full round plus a screenful in each direction, so wrapping never shows an edge
    const total = rows.length + Math.ceil(wall.clientHeight / pitch);
    const seen = new Set();
    const built = [];
    for (let i = 0; i < total; i++) {
      const row = rows[i % rows.length];
      const el = document.createElement('div');
      el.className = 'photo-row';
      let width = 0;
      for (let k = 0; width < row.period + wall.clientWidth + gap; k++) {
        const photo = row.members[k % row.members.length];
        const w = row.widths[k % row.members.length];
        // Only the first appearance of each photo is a keyboard stop
        el.append(makeTile(photo, w, !seen.has(photo)));
        seen.add(photo);
        width += w + gap;
      }
      built.push(el);
    }
    plane.replaceChildren(...built);
    draw();
  };

  /* ---------- Motion ---------- */

  const pos = { x: 0, y: 0 };
  const target = { x: 0, y: 0 };
  let frame = 0;
  let lastTime = 0;

  const wrap = (value, size) => (((value % size) + size) % size) - size;

  function draw() {
    // Rows differ in width, so each one wraps sideways on its own
    plane.style.transform = `translate3d(0, ${wrap(pos.y, unitH)}px, 0)`;
    [...plane.children].forEach((el, i) => {
      const { period, shift } = rows[i % rows.length];
      el.style.transform = `translate3d(${wrap(pos.x + shift, period)}px, 0, 0)`;
    });
  }

  const step = (now) => {
    const ease = 1 - Math.exp(-(now - lastTime) / TIME_CONSTANT);
    lastTime = now;
    pos.x += (target.x - pos.x) * ease;
    pos.y += (target.y - pos.y) * ease;
    const done = Math.hypot(target.x - pos.x, target.y - pos.y) < 0.1;
    if (done) Object.assign(pos, target);
    draw();
    frame = done ? 0 : requestAnimationFrame(step);
  };

  const glide = () => {
    if (reducedMotion.matches) {
      Object.assign(pos, target);
      draw();
    } else if (!frame) {
      lastTime = performance.now();
      frame = requestAnimationFrame(step);
    }
  };

  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
    Object.assign(target, pos);
  };

  /* ---------- Input ---------- */

  let press = null;
  let dragged = false;

  wall.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || press) return;
    stop();
    dragged = false;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, trail: [] };
  });

  wall.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x;
    const dy = e.clientY - press.y;
    if (!dragged) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      dragged = true;
      wall.setPointerCapture(e.pointerId);
      wall.classList.add('is-dragging');
    }
    press.x = e.clientX;
    press.y = e.clientY;
    press.trail.push({ t: e.timeStamp, x: e.clientX, y: e.clientY });
    pos.x = target.x += dx;
    pos.y = target.y += dy;
    draw();
  });

  const release = (e) => {
    if (!press || e.pointerId !== press.id) return;
    // Throw speed comes from the last 100 ms, so a pause before release stops dead
    const recent = press.trail.filter((p) => e.timeStamp - p.t < 100);
    press = null;
    wall.classList.remove('is-dragging');
    if (e.type === 'pointerup' && recent.length > 1) {
      const from = recent[0];
      const to = recent[recent.length - 1];
      const seconds = Math.max(e.timeStamp - from.t, 8) / 1000;
      target.x += ((to.x - from.x) / seconds) * THROW_POWER;
      target.y += ((to.y - from.y) / seconds) * THROW_POWER;
      glide();
    }
  };
  // On window: a press can end outside the wall before capture starts
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  wall.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey) return; // browser zoom
      e.preventDefault();
      if (press) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? wall.clientHeight : 1;
      const sideways = e.shiftKey && !e.deltaX;
      target.x -= (sideways ? e.deltaY : e.deltaX) * unit * WHEEL_SPEED;
      target.y -= (sideways ? 0 : e.deltaY) * unit * WHEEL_SPEED;
      glide();
    },
    { passive: false }
  );

  wall.addEventListener('keydown', (e) => {
    const move = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, 1],
      ArrowDown: [0, -1],
    }[e.key];
    if (!move) return;
    e.preventDefault();
    target.x += move[0] * 240;
    target.y += move[1] * 240;
    glide();
  });

  // Tabbing to a photo brings it to the middle
  wall.addEventListener('focusin', (e) => {
    const tile = e.target.closest('.photo-tile');
    if (!tile || !tile.matches(':focus-visible')) return;
    const photo = Number(tile.dataset.photo);
    const r = [...plane.children].indexOf(tile.parentNode) % rows.length;
    const row = rows[r];
    const k = row.members.indexOf(photo);
    target.x = (wall.clientWidth - row.widths[k]) / 2 - row.lefts[k] - row.shift;
    target.y = (wall.clientHeight - tile.offsetHeight) / 2 - r * pitch;
    glide();
    // Wrapping may put a copy in the middle instead, so mark every copy
    [...plane.children].forEach((el, i) => {
      if (i % rows.length !== r) return;
      el.querySelectorAll(`[data-photo="${photo}"]`).forEach((t) => t.classList.add('is-focused'));
    });
  });

  wall.addEventListener('focusout', () => {
    plane.querySelectorAll('.is-focused').forEach((t) => t.classList.remove('is-focused'));
  });

  /* ---------- Full photo ---------- */

  const view = document.createElement('dialog');
  view.className = 'photo-view';
  view.setAttribute('aria-label', 'Photo');
  const full = document.createElement('img');
  full.alt = '';
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Close');
  close.innerHTML = '<i class="fa-solid fa-xmark" aria-hidden="true"></i>';
  view.append(full, close);
  document.body.append(view);
  view.addEventListener('click', () => view.close());

  wall.addEventListener('click', (e) => {
    const tile = e.target.closest('.photo-tile');
    if (!tile || dragged) return;
    full.src = photos[tile.dataset.photo].full;
    view.showModal();
  });

  layout();
  // Start mid-wall so photos run off every edge
  target.x = pos.x = -rows[0].period * 0.15;
  target.y = pos.y = -pitch * 0.35;
  draw();

  let size = `${wall.clientWidth}x${wall.clientHeight}`;
  new ResizeObserver(() => {
    const now = `${wall.clientWidth}x${wall.clientHeight}`;
    // Hidden while the site search is open: keep the wall as it is
    if (now === size || !wall.clientWidth) return;
    size = now;
    wall.classList.add('is-settled'); // no entrance animation on a resize
    layout();
  }).observe(wall);
})();
