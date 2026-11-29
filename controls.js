// Canvas and pointer API references checked 2026-11-29.
// https://developer.mozilla.org/en-US/docs/Web/API/HTMLImageElement/decode
// https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/toBlob
// https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const proof = $('proof'), stage = $('stage'), sheet = $('sheet');
  const fileInput = $('file'), save = $('save'), spacing = $('spacing');
  const offsetX = $('offset-x'), offsetY = $('offset-y');
  const printView = $('view-print'), originalView = $('view-original');
  const rows = [...$('plate-list').querySelectorAll('[data-plate]')];
  const names = ['Cyan', 'Magenta', 'Yellow', 'Black'];
  const zoomLevels = [1, 1.25, 1.5];
  const newPlates = () => names.map(() => ({ on: true, x: 0, y: 0 }));
  const limit = n => Math.max(-32, Math.min(32, Math.round(n)));
  let statusTimer;
  function status(text, transient = false) {
    clearTimeout(statusTimer);
    $('status').textContent = text;
    if (transient) statusTimer = setTimeout(() => { $('status').textContent = ''; }, 3000);
  }
  let plates = newPlates(), active = 1, dotSpacing = 5, zoom = 0, original = false;
  let source, separation, name = 'Citrus', frame = 0, drag = null;
  let loadId = 0, loading = false, saving = false;

  function paint(target, image, engine) {
    if (target.width !== image.width) target.width = image.width;
    if (target.height !== image.height) target.height = image.height;
    if (original) target.getContext('2d').drawImage(image, 0, 0);
    else engine.render(target, { plates, spacing: dotSpacing, halftone: true });
  }

  function redraw() {
    frame = 0;
    if (!source) return false;
    try {
      paint(proof, source, separation);
      proof.dispatchEvent(new Event('proofpaint'));
      return true;
    } catch {
      status('Could not render this proof. Try resetting the plates.');
      return false;
    }
  }

  function requestPaint() {
    if (!frame && source) frame = requestAnimationFrame(redraw);
  }

  function syncCoordinates() {
    offsetX.value = plates[active].x;
    offsetY.value = plates[active].y;
  }

  function syncSpacing() {
    spacing.value = dotSpacing;
    const progress = (dotSpacing - 3) / 9;
    spacing.style.setProperty('--spacing-progress', (progress * 100) + '%');
    $('spacing-value').textContent = dotSpacing + ' px';
    spacing.setAttribute('aria-valuetext', dotSpacing + ' pixels');
  }

  function sync() {
    const selected = names[active];
    $('ink-count').textContent = plates.filter(plate => plate.on).length + ' / 4';
    $('active-ink').textContent = selected;
    $('active-ink').dataset.ink = active;
    printView.setAttribute('aria-pressed', String(!original));
    originalView.setAttribute('aria-pressed', String(original));
    for (const row of rows) {
      const i = Number(row.dataset.plate);
      const select = row.querySelector('[data-select]'), toggle = row.querySelector('[data-toggle]');
      row.classList.toggle('is-active', i === active);
      row.classList.toggle('is-hidden', !plates[i].on);
      select.setAttribute('aria-pressed', String(i === active));
      toggle.setAttribute('aria-pressed', String(plates[i].on));
      toggle.setAttribute('aria-label', names[i] + ' plate visibility');
      toggle.title = (plates[i].on ? 'Hide ' : 'Show ') + names[i];
      select.disabled = toggle.disabled = original;
    }
    spacing.disabled = offsetX.disabled = offsetY.disabled = original;
    syncSpacing();
    offsetX.setAttribute('aria-label', selected + ' horizontal offset in pixels');
    offsetY.setAttribute('aria-label', selected + ' vertical offset in pixels');
    syncCoordinates();
    const zoomText = zoom === 0 ? 'Fit' : (zoomLevels[zoom] * 100) + '%';
    const zoomButton = $('zoom');
    (zoomButton.querySelector('[data-zoom-label]') || zoomButton).textContent = zoomText;
    zoomButton.setAttribute('aria-label', 'Zoom: ' + zoomText + '. Change zoom');
    sheet.style.setProperty('--zoom', zoomLevels[zoom]);
    stage.dataset.view = original ? 'original' : 'print';
    stage.classList.toggle('can-drag', !original && plates[active].on);
    $('drag-hint').textContent = original ? 'Original image'
      : plates[active].on ? 'Drag to move ' + selected : selected + ' plate hidden';
    $('filename').textContent = name;
    save.disabled = !source || loading || saving;
  }

  function endDrag(revert = false) {
    if (!drag) return;
    const held = drag;
    drag = null;
    stage.classList.remove('is-dragging');
    if (stage.hasPointerCapture(held.id)) stage.releasePointerCapture(held.id);
    if (revert) {
      plates[held.index].x = held.x;
      plates[held.index].y = held.y;
      syncCoordinates();
      requestPaint();
    }
  }

  function changeView(showOriginal) {
    endDrag();
    original = showOriginal;
    sync();
    requestPaint();
  }

  rows.forEach(row => {
    const i = Number(row.dataset.plate);
    row.querySelector('[data-select]').addEventListener('click', () => {
      endDrag();
      active = i;
      sync();
    });
    row.querySelector('[data-toggle]').addEventListener('click', () => {
      endDrag();
      plates[i].on = !plates[i].on;
      sync();
      requestPaint();
    });
  });
  printView.addEventListener('click', () => changeView(false));
  originalView.addEventListener('click', () => changeView(true));
  $('zoom').addEventListener('click', () => {
    endDrag();
    zoom = (zoom + 1) % zoomLevels.length;
    sync();
  });
  $('reset').addEventListener('click', () => {
    endDrag();
    plates = newPlates(); active = 1; original = false; dotSpacing = 5; zoom = 0;
    sync();
    requestPaint();
    status('Settings reset.', true);
  });
  spacing.addEventListener('input', () => {
    dotSpacing = Math.max(3, Math.min(12, Math.round(Number(spacing.value))));
    syncSpacing();
    requestPaint();
  });

  for (const [axis, input] of [['x', offsetX], ['y', offsetY]]) {
    input.addEventListener('input', () => {
      if (!Number.isFinite(input.valueAsNumber)) return;
      plates[active][axis] = limit(input.valueAsNumber);
      requestPaint();
    });
    input.addEventListener('change', syncCoordinates);
    input.addEventListener('blur', syncCoordinates);
  }

  if (!stage.hasAttribute('tabindex')) stage.tabIndex = 0;
  stage.setAttribute('aria-describedby', 'drag-hint');
  stage.addEventListener('pointerdown', event => {
    if (!source || original || !plates[active].on || drag || event.button !== 0) return;
    if (event.target.closest('button,input,a')) return;
    const rect = proof.getBoundingClientRect();
    if (!rect.width || !rect.height || event.clientX < rect.left || event.clientX > rect.right
      || event.clientY < rect.top || event.clientY > rect.bottom) return;
    event.preventDefault();
    stage.focus({ preventScroll: true });
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('is-dragging');
    drag = { id: event.pointerId, index: active, left: event.clientX, top: event.clientY,
      x: plates[active].x, y: plates[active].y, scaleX: proof.width / rect.width, scaleY: proof.height / rect.height };
  });

  function moveDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const plate = plates[drag.index];
    const x = limit(drag.x + (event.clientX - drag.left) * drag.scaleX);
    const y = limit(drag.y + (event.clientY - drag.top) * drag.scaleY);
    if (x === plate.x && y === plate.y) return;
    plate.x = x; plate.y = y;
    syncCoordinates();
    requestPaint();
  }
  stage.addEventListener('pointermove', moveDrag);
  stage.addEventListener('pointerup', event => {
    if (drag && event.pointerId === drag.id) { moveDrag(event); endDrag(); }
  });
  stage.addEventListener('pointercancel', event => {
    if (drag && event.pointerId === drag.id) endDrag(true);
  });
  stage.addEventListener('lostpointercapture', event => {
    if (drag && event.pointerId === drag.id) endDrag();
  });

  document.addEventListener('keydown', event => {
    if (drag && event.key === 'Escape') { event.preventDefault(); endDrag(true); return; }
    if (original || !source || drag || !plates[active].on || event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.target !== stage && event.target !== proof && !event.target.closest('[data-select]')) return;
    const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!delta) return;
    event.preventDefault();
    const plate = plates[active], step = event.shiftKey ? 5 : 1;
    plate.x = limit(plate.x + delta[0] * step); plate.y = limit(plate.y + delta[1] * step);
    syncCoordinates(); requestPaint();
    status(names[active] + ' offset: ' + plate.x + ', ' + plate.y + ' px.', true);
  });

  function install(image, nextName) {
    const engine = window.PrintEngine.prepare(image);
    const first = document.createElement('canvas');
    paint(first, image, engine);
    endDrag();
    source = image; separation = engine; name = nextName;
    proof.width = image.width; proof.height = image.height;
    proof.getContext('2d').drawImage(first, 0, 0);
    sync();
    proof.dispatchEvent(new Event('proofpaint'));
  }

  async function rasterType(file) {
    const bytes = new Uint8Array(await file.slice(0, 512).arrayBuffer());
    const tag = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));
    if ([137,80,78,71,13,10,26,10].every((byte, i) => bytes[i] === byte)) return 'image/png';
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
    if (tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
    if (tag(4) === 'ftyp' && bytes.length >= 16) {
      const size = new DataView(bytes.buffer).getUint32(0);
      for (let i = 8; i + 4 <= Math.min(size, bytes.length); i += 4) {
        if (i !== 12 && (tag(i) === 'avif' || tag(i) === 'avis')) return 'image/avif';
      }
    }
    return '';
  }

  $('open').addEventListener('click', () => fileInput.click());
  fileInput.accept = 'image/png,image/jpeg,image/webp,image/avif,.png,.jpg,.jpeg,.webp,.avif';
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const id = ++loadId;
    loading = true;
    sync(); status('Opening image…');
    let url;
    try {
      const type = await rasterType(file);
      if (id !== loadId) return;
      if (!type) { status('Choose a PNG, JPEG, WebP, or AVIF image.'); return; }
      const image = new Image();
      url = URL.createObjectURL(file.slice(0, file.size, type));
      image.src = url;
      await image.decode();
      if (id !== loadId) return;
      const canvas = document.createElement('canvas');
      canvas.width = 1080; canvas.height = 820;
      const c = canvas.getContext('2d'), scale = Math.min(canvas.width / image.naturalWidth, canvas.height / image.naturalHeight);
      const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
      if (!(w > 0 && h > 0)) throw new Error('Empty image');
      c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height);
      c.imageSmoothingQuality = 'high';
      c.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      install(canvas, file.name.replace(/\.[^.]+$/, '') || 'Untitled');
      status('Image opened.', true);
    } catch {
      if (id === loadId) status('Could not open this image. Choose another file.');
    } finally {
      if (url) URL.revokeObjectURL(url);
      if (id === loadId) { loading = false; sync(); }
    }
  });

  save.addEventListener('click', async () => {
    if (!source || loading || saving) return;
    const id = loadId, filename = name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_') + (original ? '-original.png' : '-print.png');
    saving = true;
    sync();
    try {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      if (!redraw()) return;
      const snapshot = document.createElement('canvas');
      snapshot.width = proof.width; snapshot.height = proof.height;
      snapshot.getContext('2d').drawImage(proof, 0, 0);
      const blob = await new Promise(resolve => snapshot.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Empty export');
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = filename;
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      if (id === loadId) status('PNG ready.', true);
    } catch {
      if (id === loadId) status('Could not save this proof. Try again.');
    } finally {
      saving = false; sync();
    }
  });

  sync();
  (async () => {
    try {
      const sample = await window.PrintArtwork.make();
      if (!source) install(sample, 'Citrus');
    } catch {
      if (!source && !loadId) status('Open an image to start a proof.');
    }
  })();
})();
