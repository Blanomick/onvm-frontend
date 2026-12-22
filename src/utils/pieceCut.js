// ✂️ « Répondre avec un morceau de photo » : recadrage et détourage gratuits.
// Le détourage utilise MediaPipe (Google), chargé seulement à la première
// utilisation : le modèle « magic touch » détoure l'objet sous le doigt.
const MP_VERSION = "0.10.14";
const MP_URL = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/+esm`;
const MP_WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite";

// Import d'une adresse web, caché au bundler (sinon il tente de l'empaqueter)
// eslint-disable-next-line no-new-func
const importUrl = new Function("u", "return import(u)");

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Image indisponible."));
    img.src = url;
  });
}

function toBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Découpe impossible."))), type, quality);
    } catch (e) {
      reject(e);
    }
  });
}

// rect en proportions de l'image (0 à 1)
function cropCanvas(img, rect, maxSide = 1280) {
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const sx = Math.round(rect.x * W);
  const sy = Math.round(rect.y * H);
  const sw = Math.max(1, Math.round(rect.w * W));
  const sh = Math.max(1, Math.round(rect.h * H));
  const k = Math.min(1, maxSide / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(sw * k));
  c.height = Math.max(1, Math.round(sh * k));
  c.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}

export async function cropToBlob(img, rect) {
  return toBlob(cropCanvas(img, rect), "image/jpeg", 0.9);
}

let segmenterPromise = null;
function getSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const vision = await importUrl(MP_URL);
      const fileset = await vision.FilesetResolver.forVisionTasks(MP_WASM);
      return vision.InteractiveSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
        outputCategoryMask: true,
        outputConfidenceMasks: false,
      });
    })().catch((e) => {
      segmenterPromise = null;
      throw e;
    });
  }
  return segmenterPromise;
}

// Prépare le module en avance (dès qu'on choisit « Sticker »)
export function warmUpCutout() {
  getSegmenter().catch(() => undefined);
}

// Détoure l'objet sous le doigt et ajoute un contour blanc façon sticker
export async function cutoutSticker(img, rect, point) {
  const crop = cropCanvas(img, rect, 768);
  const seg = await getSegmenter();
  const kx = Math.min(0.999, Math.max(0.001, (point.x - rect.x) / rect.w));
  const ky = Math.min(0.999, Math.max(0.001, (point.y - rect.y) / rect.h));

  const mask = await new Promise((resolve, reject) => {
    try {
      seg.segment(crop, { keypoint: { x: kx, y: ky } }, (result) => {
        const m = result.categoryMask;
        if (!m) return reject(new Error("Rien à détourer ici."));
        const data = m.getAsUint8Array();
        const out = { w: m.width, h: m.height, data: Uint8Array.from(data) };
        m.close();
        resolve(out);
      });
    } catch (e) {
      reject(e);
    }
  });

  // Le point touché fait partie de l'objet : on s'en sert pour savoir quel côté garder
  const at = mask.data[Math.min(mask.h - 1, Math.floor(ky * mask.h)) * mask.w + Math.min(mask.w - 1, Math.floor(kx * mask.w))];
  // on garde la même catégorie que le pixel touché

  const w = crop.width;
  const h = crop.height;
  const ctx = crop.getContext("2d");
  const pix = ctx.getImageData(0, 0, w, h);
  let minX = w, minY = h, maxX = 0, maxY = 0, kept = 0;
  for (let y = 0; y < h; y += 1) {
    const my = Math.min(mask.h - 1, Math.floor((y / h) * mask.h));
    for (let x = 0; x < w; x += 1) {
      const mx = Math.min(mask.w - 1, Math.floor((x / w) * mask.w));
      const v = mask.data[my * mask.w + mx];
      const fg = v === at;
      const i = (y * w + x) * 4 + 3;
      if (fg) {
        kept += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      } else pix.data[i] = 0;
    }
  }
  if (kept < w * h * 0.01 || kept > w * h * 0.985) throw new Error("Rien à détourer ici.");
  ctx.putImageData(pix, 0, 0);

  // Contour blanc + recadrage serré
  const r = Math.max(4, Math.round(Math.max(w, h) * 0.025));
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  const out = document.createElement("canvas");
  out.width = bw + r * 2 + 4;
  out.height = bh + r * 2 + 4;
  const o = out.getContext("2d");
  const white = document.createElement("canvas");
  white.width = w;
  white.height = h;
  const wc = white.getContext("2d");
  wc.drawImage(crop, 0, 0);
  wc.globalCompositeOperation = "source-in";
  wc.fillStyle = "#fff";
  wc.fillRect(0, 0, w, h);
  const ox = r + 2 - minX;
  const oy = r + 2 - minY;
  for (let a = 0; a < 24; a += 1) {
    const t = (a / 24) * Math.PI * 2;
    o.drawImage(white, ox + Math.cos(t) * r, oy + Math.sin(t) * r);
  }
  o.drawImage(crop, ox, oy);
  return toBlob(out, "image/png");
}
