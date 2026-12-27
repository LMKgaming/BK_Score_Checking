import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, "../public/icons");
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function insideRoundedRect(x, y, size, radius) {
  const cx = Math.min(Math.max(x, radius), size - 1 - radius);
  const cy = Math.min(Math.max(y, radius), size - 1 - radius);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function isLetterPixel(nx, ny) {
  // Crisp geometric "BK" bars in normalized [0, 1] coordinates
  const stemB = nx >= 0.2 && nx <= 0.28 && ny >= 0.26 && ny <= 0.74;
  const topB = nx >= 0.2 && nx <= 0.44 && ny >= 0.26 && ny <= 0.34;
  const midB = nx >= 0.2 && nx <= 0.43 && ny >= 0.46 && ny <= 0.54;
  const botB = nx >= 0.2 && nx <= 0.44 && ny >= 0.66 && ny <= 0.74;
  const rightBTop = nx >= 0.38 && nx <= 0.46 && ny >= 0.3 && ny <= 0.5;
  const rightBBot = nx >= 0.39 && nx <= 0.47 && ny >= 0.5 && ny <= 0.7;

  const stemK = nx >= 0.56 && nx <= 0.64 && ny >= 0.26 && ny <= 0.74;
  const diagUp = ny <= 0.52 && ny >= 0.26 && Math.abs((nx - 0.61) - (0.52 - ny) * 0.78) <= 0.055;
  const diagDn = ny >= 0.48 && ny <= 0.74 && Math.abs((nx - 0.61) - (ny - 0.48) * 0.78) <= 0.055;

  return stemB || topB || midB || botB || rightBTop || rightBBot || stemK || diagUp || diagDn;
}

function renderIconPng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = Math.max(2, Math.round(size * 0.22));

  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < size; x += 1) {
      const px = rowStart + 1 + x * 4;
      if (!insideRoundedRect(x, y, size, radius)) {
        raw[px + 3] = 0;
        continue;
      }
      const nx = x / (size - 1);
      const ny = y / (size - 1);
      if (isLetterPixel(nx, ny)) {
        raw[px] = 255;
        raw[px + 1] = 255;
        raw[px + 2] = 255;
        raw[px + 3] = 255;
      } else {
        // HCMUT blue subtle vertical gradient (#0056b3 -> #003a78)
        const t = ny;
        raw[px] = Math.round(0 + t * 8);
        raw[px + 1] = Math.round(108 - t * 44);
        raw[px + 2] = Math.round(196 - t * 56);
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

for (const size of [16, 48, 128]) {
  const filePath = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(filePath, renderIconPng(size));
  console.log(`Generated ${path.relative(process.cwd(), filePath)} (${size}x${size})`);
}
