import { Hono } from 'hono';

export const pwaIconsApp = new Hono();

function generateEduCorePng(size: number): Uint8Array {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Uint8Array) => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const makeChunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length, false);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false);
    return out;
  };

  const stride = 1 + size * 3;
  const raw = new Uint8Array(size * stride);
  for (let y = 0; y < size; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      let r = 11, g = 31, b = 58; // #0B1F3A Navy
      const dx = Math.abs(nx - 0.5), dy = Math.abs(ny - 0.30);
      if (dx / 0.28 + dy / 0.12 <= 1) { r = 13; g = 148; b = 136; } // Teal Cap
      else if (nx >= 0.28 && nx <= 0.72 && ny >= 0.44 && ny <= 0.76) {
        const isSpine = Math.abs(nx - 0.5) < 0.025;
        const isLine = (ny > 0.51 && ny < 0.55) || (ny > 0.62 && ny < 0.66);
        if (!isSpine && !isLine) { r = 255; g = 255; b = 255; }
        else if (isLine && nx > 0.53) { r = 212; g = 161; b = 62; } // Gold Accent
      }
      const idx = rowStart + 1 + x * 3;
      raw[idx] = r; raw[idx + 1] = g; raw[idx + 2] = b;
    }
  }

  const blocks: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  let off = 0, a = 1, b = 0;
  for (let i = 0; i < raw.length; i++) { a = (a + raw[i]) % 65521; b = (b + a) % 65521; }
  while (off < raw.length) {
    const len = Math.min(65535, raw.length - off);
    const hdr = new Uint8Array(5);
    hdr[0] = off + len >= raw.length ? 1 : 0;
    const hdv = new DataView(hdr.buffer);
    hdv.setUint16(1, len, true);
    hdv.setUint16(3, (~len) & 0xffff, true);
    blocks.push(hdr, raw.subarray(off, off + len));
    off += len;
  }
  const adler = new Uint8Array(4);
  new DataView(adler.buffer).setUint32(0, ((b * 65536) + a) >>> 0, false);
  blocks.push(adler);

  const idat = new Uint8Array(blocks.reduce((s, x) => s + x.length, 0));
  let p = 0; for (const blk of blocks) { idat.set(blk, p); p += blk.length; }

  const ihdr = new Uint8Array(13);
  const idv = new DataView(ihdr.buffer);
  idv.setUint32(0, size, false); idv.setUint32(4, size, false);
  ihdr[8] = 8; ihdr[9] = 2;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const c1 = makeChunk('IHDR', ihdr), c2 = makeChunk('IDAT', idat), c3 = makeChunk('IEND', new Uint8Array(0));
  const png = new Uint8Array(sig.length + c1.length + c2.length + c3.length);
  png.set(sig, 0); png.set(c1, sig.length); png.set(c2, sig.length + c1.length); png.set(c3, sig.length + c1.length + c2.length);
  return png;
}

pwaIconsApp.get('/educore-icon-192.png', () => new Response(generateEduCorePng(192) as any, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } }));
pwaIconsApp.get('/educore-icon-512.png', () => new Response(generateEduCorePng(512) as any, { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=86400' } }));
