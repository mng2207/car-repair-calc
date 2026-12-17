// Çekicin YOLO11 ONNX exports (AGPL-3.0). See VISION.md for sources and limits.
// Only model files are downloaded. Photos remain in the browser.
const digests = {
  'damage.onnx': '8ce4fd14a2bdfde54dda0aab3ebc1f8b58e23ce1f5d6429337e4675338b4e75c',
  'parts.onnx': '0ff1edfd86ffb03b89de0bd5b4be1f81f83096ae1efec2ea24708dde7077f9ee'
};
const assets = new URL('./vision/', location.href).href;
importScripts(assets + 'ort.wasm.min.js');
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = assets;

async function model(name) {
  const response = await fetch(assets + name);
  if (!response.ok) throw Error('Model unavailable');
  const bytes = await response.arrayBuffer();
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  if (Array.from(hash, b => b.toString(16).padStart(2, '0')).join('') !== digests[name]) {
    throw Error('Model checksum mismatch');
  }
  return ort.InferenceSession.create(bytes, { executionProviders: ['wasm'] });
}

const side = 640;
async function inputFor(blob) {
  const image = await createImageBitmap(blob);
  const scale = side / Math.max(image.width, image.height);
  const w = Math.round(image.width * scale), h = Math.round(image.height * scale);
  const ctx = new OffscreenCanvas(side, side).getContext('2d');
  ctx.fillStyle = '#727272';
  ctx.fillRect(0, 0, side, side);
  ctx.drawImage(image, Math.floor((side-w)/2), Math.floor((side-h)/2), w, h);
  image.close();
  const pixels = ctx.getImageData(0, 0, side, side).data;
  const area = side * side;
  const rgb = new Float32Array(3 * area);
  for (let i = 0; i < area; i++) {
    rgb[i] = pixels[4*i] / 255;
    rgb[i+area] = pixels[4*i+1] / 255;
    rgb[i+2*area] = pixels[4*i+2] / 255;
  }
  return { tensor: new ort.Tensor('float32', rgb, [1,3,side,side]), width: w, height: h };
}

function intersection(a, b) {
  const w = Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x));
  const h = Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  return w*h;
}

// Remove duplicate predictions while keeping separate damaged regions in one view.
async function detect(session, images, floors) {
  const { output0 } = await session.run({ images });
  const { data, dims: [, rows, n] } = output0;
  const candidates = [];
  for (let i = 0; i < n; i++) {
    let score = 0, id = 0;
    for (let row = 4; row < rows; row++) {
      const value = data[row*n+i];
      if (value > score) { score = value; id = row-4; }
    }
    if (score < floors[id]) continue;
    const w = data[2*n+i], h = data[3*n+i];
    candidates.push({ id, score, w, h, x: data[i]-w/2, y: data[n+i]-h/2 });
  }
  output0.dispose();
  const kept = [];
  for (const box of candidates.sort((a,b) => b.score-a.score)) {
    const duplicate = kept.some(other => {
      const area = intersection(box, other);
      return area / (box.w*box.h + other.w*other.h - area) > 0.45;
    });
    if (!duplicate) kept.push(box);
  }
  return kept;
}

const parts = ['windshield','headlights','rear_trunk_glass','body_repair','side_mirrors',
  'taillights','hood','trunk_lid','door_body','fender','bumper','fender','bumper','body_repair'];

function matchPart(damage, regions) {
  // A part is usable only if the two models agree on location and type.
  const compatible = regions.filter(p => {
    if (damage.id === 3) return p.id === 0 || p.id === 2 || p.id === 4;
    if (damage.id === 4) return [1,4,5].includes(p.id);
    return p.id === 3 || p.id >= 6;
  });
  let best = null, max = 0;
  for (const p of compatible) {
    const overlap = intersection(p, damage) / Math.min(p.w*p.h, damage.w*damage.h);
    if (overlap >= 0.45 && overlap*p.score > max) {
      best = parts[p.id];
      max = overlap*p.score;
    }
  }
  // When the lamp itself is unlabelled, use adjacent body panels to identify the view.
  if (!best && damage.id === 4) {
    const near = regions.filter(p => p.score >= 0.5 &&
      damage.x + damage.w >= p.x && damage.x <= p.x+p.w &&
      Math.abs(damage.y - (p.y+p.h)) < damage.h);
    const front = near.some(p => p.id === 6);
    const rear = near.some(p => p.id === 7);
    if (front !== rear) return front ? 'headlights' : 'taillights';
  }
  return best;
}

let sessions;
self.onmessage = async ({ data: photos }) => {
  try {
    sessions ||= Promise.all([model('damage.onnx'), model('parts.onnx')]);
    const [damageNet, partsNet] = await sessions;
    const ids = new Set();
    let suggestPaint = false;
    for (const [index, photo] of photos.entries()) {
      postMessage({ progress: index+1 });
      const { tensor, width, height } = await inputFor(photo);
      // Dents, scratches, cracks, shattered glass, lamps and tyres, in training order.
      // Reflections on lenses and shadows at wheels need a higher confidence.
      const defects = await detect(damageNet, tensor, [0.30,0.32,0.40,0.28,0.65,0.70]);
      const regions = defects.length ? await detect(partsNet, tensor, Array(14).fill(0.35)) : [];
      tensor.dispose();
      for (const d of defects) {
        const part = matchPart(d, regions);
        if (d.id === 1) { suggestPaint = true; continue; }
        if (d.id === 5) {
          // A tyre against the frame edge or partially hidden by snow can look flat.
          const bottom = Math.floor((side-height)/2) + height;
          if (d.score >= 0.95 && d.y+d.h < bottom-2) ids.add('flat_tire');
          continue;
        }
        // Avoid billing a small reflection as a window when no part confirms it.
        if (d.id === 3 && !part && d.score < 0.8 && d.w*d.h < width*height*0.05) continue;
        if (d.id === 3) ids.add(part || 'generic_glass');
        else if (d.id === 4) ids.add(part || 'lamp_repair');
        else if (part || d.id === 0) ids.add(part || 'body_repair');
        else ids.add('exterior_crack');
      }
    }
    postMessage({ ids: [...ids], suggestPaint, paintScope: 'local' });
  } catch (error) {
    console.error('Ошибка распознавания фото', error.message);
    postMessage({ failed: true });
  }
};
