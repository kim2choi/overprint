/* Canvas 2D and ResizeObserver, desktop browsers. Checked 2026-11-29.
   https://html.spec.whatwg.org/multipage/canvas.html#drawing-images
   https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver */
(() => {
  const proof = document.getElementById('proof');
  const sheet = document.getElementById('sheet');
  const stage = document.getElementById('stage');
  const loupe = document.getElementById('loupe');
  const rulers = ['ruler-x', 'ruler-y'].map(id => document.getElementById(id));
  let sample = { x: 576, y: 530 };
  let pending = 0;

  function surface(canvas) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const pixelsWide = Math.round(width * dpr);
    const pixelsHigh = Math.round(height * dpr);
    if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
      canvas.width = pixelsWide;
      canvas.height = pixelsHigh;
    }
    const context = canvas.getContext('2d');
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { context, width, height };
  }

  function inspect() {
    pending = 0;
    const { context, width, height } = surface(loupe);
    if (!width || !height) return;
    const cropWidth = width / 6;
    const cropHeight = height / 6;
    context.fillStyle = '#f5f5ed';
    context.fillRect(0, 0, width, height);
    context.imageSmoothingEnabled = false;
    context.drawImage(proof, sample.x - cropWidth / 2, sample.y - cropHeight / 2,
      cropWidth, cropHeight, 0, 0, width, height);
  }

  function scheduleInspection() {
    if (!pending) pending = requestAnimationFrame(inspect);
  }

  function drawRulers() {
    const bounds = proof.getBoundingClientRect();
    if (!bounds.width) return;
    const scale = bounds.width / proof.width;
    rulers.forEach((canvas, axis) => {
      const { context, width, height } = surface(canvas);
      const rect = canvas.getBoundingClientRect();
      context.clearRect(0, 0, width, height);
      context.save();
      // Rotate the vertical strip so both rulers can use the same tick coordinates.
      if (axis) { context.translate(0, height); context.rotate(-Math.PI / 2); }
      const length = axis ? height : width;
      const depth = axis ? width : height;
      const origin = axis ? rect.bottom - bounds.top : bounds.left - rect.left;
      const direction = axis ? -1 : 1;
      const limits = [(0 - origin) / (scale * direction), (length - origin) / (scale * direction)];
      const major = scale < .52 ? 200 : 100;
      const minor = major / 4;
      const first = Math.ceil(Math.min(...limits) / minor) * minor;
      context.font = '8px Menlo, Consolas, monospace';
      context.lineWidth = 1;
      context.strokeStyle = '#a3acb0';
      context.fillStyle = '#525e64';
      context.beginPath();
      for (let value = first; value <= Math.max(...limits); value += minor) {
        const p = Math.round(origin + value * scale * direction) + .5;
        const isMajor = value % major === 0;
        const line = isMajor ? 7 : value % (2 * minor) === 0 ? 5 : 3;
        context.moveTo(p, depth); context.lineTo(p, depth - line);
        if (isMajor && p > 6 && p < length - 13) context.fillText(String(value), p + 2, depth - 9);
      }
      context.stroke();
      context.restore();
    });
  }

  stage.addEventListener('pointermove', event => {
    const rect = proof.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX >= rect.right ||
        event.clientY < rect.top || event.clientY >= rect.bottom) return;
    sample = {
      x: Math.floor((event.clientX - rect.left) * proof.width / rect.width),
      y: Math.floor((event.clientY - rect.top) * proof.height / rect.height)
    };
    scheduleInspection();
  });
  proof.addEventListener('proofpaint', scheduleInspection);
  new MutationObserver(drawRulers).observe(sheet, { attributes: true, attributeFilter: ['style'] });
  const observer = new ResizeObserver(() => { drawRulers(); scheduleInspection(); });
  observer.observe(stage);
  observer.observe(loupe.parentElement);
})();
