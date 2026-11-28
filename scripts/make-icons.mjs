/* PNG icons from the StudyRescue mark: a teal rounded square and a white check.
   Uses only Node built-ins. Run: node scripts/make-icons.mjs */
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "icons");

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function png(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * stride] = 0;
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

function paint(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const radius = Math.round(size * 0.22);
  const thick = Math.max(2, Math.round(size * 0.055));
  const scale = maskable ? 0.62 : 1;
  const shift = (1 - scale) / 2;
  const pts = [
    [0.28 * scale + shift, 0.54 * scale + shift],
    [0.45 * scale + shift, 0.72 * scale + shift],
    [0.76 * scale + shift, 0.34 * scale + shift]
  ];
  function insideRound(x, y) {
    if (maskable) return true;
    const rx = x < radius ? radius - x : x >= size - radius ? x - (size - radius - 1) : 0;
    const ry = y < radius ? radius - y : y >= size - radius ? y - (size - radius - 1) : 0;
    if (!rx || !ry) return true;
    return rx * rx + ry * ry <= radius * radius;
  }
  function seg(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const len = dx * dx + dy * dy || 1;
    let t = ((px - ax) * dx + (py - ay) * dy) / len;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    const qx = ax + t * dx;
    const qy = ay + t * dy;
    return Math.hypot(px - qx, py - qy);
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = (y * size + x) * 4;
      if (!insideRound(x, y)) continue;
      buf[i] = 12;
      buf[i + 1] = 107;
      buf[i + 2] = 98;
      buf[i + 3] = 255;
      const nx = x / (size - 1);
      const ny = y / (size - 1);
      const dist = Math.min(
        seg(nx, ny, pts[0][0], pts[0][1], pts[1][0], pts[1][1]),
        seg(nx, ny, pts[1][0], pts[1][1], pts[2][0], pts[2][1])
      );
      if (dist * size <= thick) {
        buf[i] = 255;
        buf[i + 1] = 255;
        buf[i + 2] = 255;
      }
    }
  }
  return buf;
}

function write(name, size, maskable) {
  writeFileSync(join(root, name), png(size, size, paint(size, maskable)));
}

write("icon-192.png", 192, false);
write("icon-512.png", 512, false);
write("icon-maskable-512.png", 512, true);
write("maskable-512.png", 512, true);
write("apple-touch-icon.png", 180, false);
