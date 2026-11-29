// Canvas 2D API references, checked 2026-11-29.
// https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/globalCompositeOperation
// https://developer.mozilla.org/en-US/docs/Web/API/CanvasRenderingContext2D/getImageData
(() => {
  'use strict';

  const PAPER = '#faf7ed';
  const INKS = [[0, 184, 217], [238, 29, 126], [255, 225, 9], [28, 30, 31]];
  const ANGLES = [15, 75, 0, 45].map(degrees => degrees * Math.PI / 180);
  const PHASE = [[0.07, 0.29], [0.41, 0.13], [0.23, 0.47], [0.33, 0.06]];
  const clamp = value => Math.max(0, Math.min(1, value));
  const absorption = INKS.map(ink => ink.map(value => 1 - value / 255));
  const packedInks = INKS.map(([r, g, b]) => {
    const rgba = new Uint8Array(256 * 4);
    for (let alpha = 0; alpha < 256; alpha++) rgba.set([r, g, b, alpha], alpha * 4);
    return new Uint32Array(rgba.buffer);
  });

  function separate(data, size) {
    const tones = INKS.map(() => new Uint8ClampedArray(size));
    const [cyan, magenta, yellow] = absorption;
    for (let i = 0; i < size; i++) {
      const p = 4 * i, alpha = data[p + 3] / 255;
      if (alpha === 0) continue;
      const r = 1 - alpha * (1 - data[p] / 255);
      const g = 1 - alpha * (1 - data[p + 1] / 255);
      const b = 1 - alpha * (1 - data[p + 2] / 255);
      const high = Math.max(r, g, b), chroma = high - Math.min(r, g, b);
      const gray = (1 - high) / absorption[3][1];

      // Neutral lettering belongs entirely to the key plate, including antialiased edges.
      if (chroma < 1 / 255) {
        tones[3][i] = 255 * gray;
        continue;
      }
      const key = clamp(gray * (1 - 0.5 * chroma / high));
      const red = r / (1 - absorption[3][0] * key);
      const green = g / (1 - absorption[3][1] * key);
      const blue = b / (1 - absorption[3][2] * key);
      let c = clamp(1 - red), m = clamp(1 - green), y = clamp(1 - blue);
      // Each process pigment also absorbs a little outside its main color band.
      for (let pass = 0; pass < 2; pass++) {
        c = clamp((1 - red / ((1 - magenta[0] * m) * (1 - yellow[0] * y))) / cyan[0]);
        m = clamp((1 - green / ((1 - cyan[1] * c) * (1 - yellow[1] * y))) / magenta[1]);
        y = clamp((1 - blue / ((1 - cyan[2] * c) * (1 - magenta[2] * m))) / yellow[2]);
      }
      tones[0][i] = 255 * c;
      tones[1][i] = 255 * m;
      tones[2][i] = 255 * y;
      tones[3][i] = 255 * key;
    }
    return tones;
  }

  // Rank a periodic spot function by area. A 50% tint covers half the paper,
  // while shadows naturally close into a lattice of tiny paper-colored holes.
  function makeSpot() {
    const side = 256, bins = 4096;
    const cos = Float64Array.from({length: side}, (_, n) => Math.cos(2 * Math.PI * n / side));
    const field = new Uint16Array(side * side), histogram = new Uint32Array(bins);
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        const bin = Math.round((2 - cos[x] - cos[y]) * (bins - 1) / 4);
        field[y * side + x] = bin;
        histogram[bin]++;
      }
    }
    const ranks = new Uint8Array(bins);
    let before = 0;
    for (let bin = 0; bin < bins; bin++) {
      ranks[bin] = 1 + Math.floor(255 * (before + histogram[bin] / 2) / field.length);
      before += histogram[bin];
    }
    return Uint8Array.from(field, bin => ranks[bin]);
  }

  let spot;
  const screens = new Map();

  function pixelScreen(spacing, plate) {
    let group = screens.get(spacing);
    if (!group) {
      if (screens.size === 2) screens.delete(screens.keys().next().value);
      screens.set(spacing, group = []);
    }
    if (group[plate]) return group[plate];
    if (!spot) spot = makeSpot();

    const cos = Math.cos(ANGLES[plate]) / spacing, sin = Math.sin(ANGLES[plate]) / spacing;
    const subU = [], subV = [], samples = 6;
    for (let y = 0; y < samples; y++) {
      for (let x = 0; x < samples; x++) {
        const dx = (x + 0.5) / samples - 0.5, dy = (y + 0.5) / samples - 0.5;
        subU.push(Math.round(256 * (cos * dx + sin * dy)));
        subV.push(Math.round(256 * (cos * dy - sin * dx)));
      }
    }

    // Integrate the rotated dot over one output pixel at 36 positions.
    // This small lookup is shared by every source printed at this screen ruling.
    const table = new Uint8Array(64 * 64 * 256), counts = new Uint8Array(256);
    const coverage = Uint8Array.from({length: samples * samples + 1}, (_, n) => Math.round(255 * n / (samples * samples)));
    for (let v = 0; v < 64; v++) {
      for (let u = 0; u < 64; u++) {
        counts.fill(0);
        for (let j = 0; j < subU.length; j++) {
          const col = (4 * u + subU[j]) & 255, row = (4 * v + subV[j]) & 255;
          counts[spot[(row << 8) + col]]++;
        }
        let area = 0;
        const base = ((v << 6) + u) << 8;
        for (let tone = 0; tone < 256; tone++) {
          area += counts[tone];
          table[base + tone] = coverage[area];
        }
      }
    }
    group[plate] = table;
    return table;
  }

  function prepare(sourceCanvas) {
    const width = sourceCanvas.width, height = sourceCanvas.height;
    if (!width || !height) throw new RangeError('The source image must have a nonzero width and height.');
    const source = sourceCanvas.getContext('2d').getImageData(0, 0, width, height, {colorSpace: 'srgb'});
    const tones = separate(source.data, width * height);
    const plates = new Array(4);
    let scratch, pixels;

    function inkLayer(index, spacing) {
      let layer = plates[index];
      if (!layer) {
        const canvas = (sourceCanvas.ownerDocument || document).createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        plates[index] = layer = {canvas, ctx, spacing: -1};
        if (!scratch) {
          scratch = ctx.createImageData(width, height);
          pixels = new Uint32Array(scratch.data.buffer);
        }
      }
      if (layer.spacing === spacing) return layer.canvas;

      const tone = tones[index], color = packedInks[index];
      if (spacing === 0) {
        for (let p = 0; p < pixels.length; p++) pixels[p] = color[tone[p]];
      } else {
        const screen = pixelScreen(spacing, index), unit = 1 << 20;
        const cos = Math.round(unit * Math.cos(ANGLES[index]) / spacing);
        const sin = Math.round(unit * Math.sin(ANGLES[index]) / spacing);
        const startU = Math.round(unit * PHASE[index][0] + (cos + sin) / 2 + unit / 128);
        const startV = Math.round(unit * PHASE[index][1] + (cos - sin) / 2 + unit / 128);
        let p = 0;
        for (let y = 0; y < height; y++) {
          let u = startU + y * sin, v = startV + y * cos;
          for (let x = 0; x < width; x++, p++, u += cos, v -= sin) {
            const cell = (((v >>> 14) & 63) << 6) + ((u >>> 14) & 63);
            pixels[p] = color[screen[(cell << 8) + tone[p]]];
          }
        }
      }
      layer.ctx.putImageData(scratch, 0, 0);
      layer.spacing = spacing;
      return layer.canvas;
    }

    return {
      render(output, options = {}) {
        if (output.width !== width) output.width = width;
        if (output.height !== height) output.height = height;
        const ctx = output.getContext('2d');
        const requested = Number.isFinite(options.spacing) ? options.spacing : 4.5;
        const spacing = options.halftone === false ? 0 : Math.max(2, Math.min(14, requested));
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = PAPER;
        ctx.fillRect(0, 0, width, height);
        ctx.globalCompositeOperation = 'multiply';
        ctx.imageSmoothingEnabled = true;
        for (let i = 0; i < 4; i++) {
          const plate = options.plates?.[i];
          if (plate?.on === false) continue;
          const x = Number.isFinite(plate?.x) ? plate.x : 0;
          const y = Number.isFinite(plate?.y) ? plate.y : 0;
          ctx.drawImage(inkLayer(i, spacing), x, y);
        }
        ctx.restore();
        return output;
      }
    };
  }

  window.PrintEngine = Object.freeze({prepare});
})();
