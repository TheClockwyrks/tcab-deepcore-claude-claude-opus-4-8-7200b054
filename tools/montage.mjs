// Dev-only: tile several PNGs into one image for visual inspection via the Read tool.
// Uses a tiny zlib-based PNG decoder (Node has zlib) since no image lib is present.
import { readFileSync, writeFileSync } from "node:fs";
import zlib from "node:zlib";

function decodePNG(buf) {
  let p = 8;
  let w = 0, h = 0, bitDepth = 0, colorType = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p); const type = buf.toString("ascii", p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bitDepth = data[8]; colorType = data[9]; }
    else if (type === "IDAT") idat.push(data);
    else if (type === "IEND") break;
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const channels = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 0 ? 1 : 4;
  const bpp = channels; const stride = w * bpp;
  const out = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  let rp = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[rp++]; const line = Buffer.from(raw.subarray(rp, rp + stride)); rp += stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? line[x - bpp] : 0; const b = prev[x]; const c = x >= bpp ? prev[x - bpp] : 0;
      let v = line[x];
      if (filter === 1) v = (v + a) & 255;
      else if (filter === 2) v = (v + b) & 255;
      else if (filter === 3) v = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) { const pp = a + b - c; const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = (v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255; }
      line[x] = v;
    }
    prev = line;
    for (let x = 0; x < w; x++) {
      const si = x * bpp; const di = (y * w + x) * 4;
      if (channels === 4) { out[di] = line[si]; out[di + 1] = line[si + 1]; out[di + 2] = line[si + 2]; out[di + 3] = line[si + 3]; }
      else if (channels === 3) { out[di] = line[si]; out[di + 1] = line[si + 1]; out[di + 2] = line[si + 2]; out[di + 3] = 255; }
      else { out[di] = out[di + 1] = out[di + 2] = line[si]; out[di + 3] = 255; }
    }
  }
  return { w, h, data: out };
}

function encodePNG(w, h, data) {
  const stride = w * 4; const raw = Buffer.alloc((stride + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (stride + 1)] = 0; data.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride); }
  const comp = zlib.deflateSync(raw);
  const chunk = (type, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(type, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", comp), chunk("IEND", Buffer.alloc(0))]);
}
let crcTable;
function crc(buf) { if (!crcTable) { crcTable = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; } } let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

// args: outPath cols scale bg file1 file2 ...
const [, , outPath, colsS, scaleS, bg, ...files] = process.argv;
const cols = parseInt(colsS), scale = parseInt(scaleS);
const imgs = files.map((f) => decodePNG(readFileSync(f)));
const cw = Math.max(...imgs.map((i) => i.w)), ch = Math.max(...imgs.map((i) => i.h));
const rows = Math.ceil(imgs.length / cols);
const pad = 4;
const W = cols * (cw * scale + pad) + pad, H = rows * (ch * scale + pad) + pad;
const out = Buffer.alloc(W * H * 4);
const [br, bgg, bb] = [parseInt(bg.slice(1, 3), 16), parseInt(bg.slice(3, 5), 16), parseInt(bg.slice(5, 7), 16)];
for (let i = 0; i < W * H; i++) { out[i * 4] = br; out[i * 4 + 1] = bgg; out[i * 4 + 2] = bb; out[i * 4 + 3] = 255; }
imgs.forEach((im, idx) => {
  const gx = (idx % cols) * (cw * scale + pad) + pad, gy = Math.floor(idx / cols) * (ch * scale + pad) + pad;
  for (let y = 0; y < im.h * scale; y++) for (let x = 0; x < im.w * scale; x++) {
    const si = (Math.floor(y / scale) * im.w + Math.floor(x / scale)) * 4;
    const a = im.data[si + 3] / 255;
    const di = ((gy + y) * W + (gx + x)) * 4;
    out[di] = im.data[si] * a + out[di] * (1 - a);
    out[di + 1] = im.data[si + 1] * a + out[di + 1] * (1 - a);
    out[di + 2] = im.data[si + 2] * a + out[di + 2] * (1 - a);
    out[di + 3] = 255;
  }
});
writeFileSync(outPath, encodePNG(W, H, out));
console.log("wrote", outPath, W + "x" + H);
