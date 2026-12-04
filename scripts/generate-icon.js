const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function pointInPolygon(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function createPng256() {
  const size = 256;
  const raw = Buffer.alloc(size * (1 + size * 4), 0);
  const margin = 16;
  const radius = 52;
  const innerMin = margin;
  const innerMax = size - margin;

  const shieldOuter = [
    [128, 46],
    [192, 72],
    [192, 130],
    [176, 174],
    [128, 212],
    [80, 174],
    [64, 130],
    [64, 72],
  ];

  const shieldInner = [
    [128, 66],
    [174, 86],
    [174, 128],
    [162, 162],
    [128, 192],
    [94, 162],
    [82, 128],
    [82, 86],
  ];

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;

    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      let inside = false;
      if (x >= innerMin && x < innerMax && y >= innerMin && y < innerMax) {
        const cx =
          x < innerMin + radius
            ? innerMin + radius
            : x >= innerMax - radius
            ? innerMax - radius - 1
            : x;
        const cy =
          y < innerMin + radius
            ? innerMin + radius
            : y >= innerMax - radius
            ? innerMax - radius - 1
            : y;
        const dx = x - cx;
        const dy = y - cy;
        inside = dx * dx + dy * dy <= radius * radius;
      }

      if (!inside) {
        raw[idx + 3] = 0;
        continue;
      }

      const inOuter = pointInPolygon(x, y, shieldOuter);
      const inInner = pointInPolygon(x, y, shieldInner);
      const dotDist = Math.hypot(x - 128, y - 126);

      if ((inOuter && !inInner) || dotDist <= 14) {
        // Crisp off-white shield + radar core dot (#4ade80 for core, #eceef2 for shield)
        if (dotDist <= 14) {
          raw[idx] = 74;
          raw[idx + 1] = 222;
          raw[idx + 2] = 128;
          raw[idx + 3] = 255;
        } else {
          raw[idx] = 236;
          raw[idx + 1] = 238;
          raw[idx + 2] = 242;
          raw[idx + 3] = 255;
        }
      } else {
        raw[idx] = 23;
        raw[idx + 1] = 25;
        raw[idx + 2] = 29;
        raw[idx + 3] = 255;
      }
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([sig, makeChunk('IHDR', ihdr), makeChunk('IDAT', idat), makeChunk('IEND', Buffer.alloc(0))]);
}

function createIcoFromPng(pngBuffer) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = 0;
  entry[1] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuffer]);
}

const assetsDir = path.join(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });
const png = createPng256();
const ico = createIcoFromPng(png);
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png);
fs.writeFileSync(path.join(assetsDir, 'icon.ico'), ico);
console.log('Generated SnapAudit shield icons.');
