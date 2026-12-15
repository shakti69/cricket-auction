// Minimal spec-compliant QR Code SVG generator (Byte mode, ECC Level L, Versions 1-6)
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const gfMul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function rsPoly(deg) {
  let p = [1];
  for (let i = 0; i < deg; i++) {
    const q = new Array(p.length + 1).fill(0);
    for (let j = 0; j < p.length; j++) {
      q[j] ^= p[j];
      q[j + 1] ^= gfMul(p[j], EXP[i]);
    }
    p = q;
  }
  return p;
}

function rsEncode(data, ecLen) {
  const gen = rsPoly(ecLen);
  const res = new Uint8Array(data.length + ecLen);
  res.set(data);
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef) {
      for (let j = 0; j < gen.length; j++) res[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return res.slice(data.length);
}

// Versions 1..6 (ECC-L): [totalCodewords, ecPerBlock, dataCodewords, alignPos]
const VERSIONS = [
  null,
  [26, 7, 19, []],
  [44, 10, 34, [6, 18]],
  [70, 15, 55, [6, 22]],
  [100, 20, 80, [6, 26]],
  [134, 26, 108, [6, 30]],
  [172, 18, 136, [6, 34]], // 2 blocks of 68 data + 18 ec
];

export function qrSvg(text, size = 210) {
  const bytes = new TextEncoder().encode(text);
  let ver = 1;
  while (ver <= 6 && bytes.length + 2 > VERSIONS[ver][2]) ver++;
  if (ver > 6) throw Error('URL too long for QR');

  const [, ecLen, dataCap, align] = VERSIONS[ver];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < dataCap * 8; i++) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  for (let pad = 0; data.length < dataCap; pad++) data.push(pad % 2 ? 0x11 : 0xec);

  let finalBytes;
  if (ver === 6) {
    const b1 = data.slice(0, 68), b2 = data.slice(68, 136);
    const e1 = rsEncode(b1, ecLen), e2 = rsEncode(b2, ecLen);
    finalBytes = [];
    for (let i = 0; i < 68; i++) finalBytes.push(b1[i], b2[i]);
    for (let i = 0; i < ecLen; i++) finalBytes.push(e1[i], e2[i]);
  } else {
    finalBytes = [...data, ...rsEncode(data, ecLen)];
  }

  const n = ver * 4 + 17;
  const grid = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
  const fixed = Array.from({ length: n }, () => new Uint8Array(n));
  const setMod = (r, c, v, isFixed = true) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      grid[r][c] = v ? 1 : 0;
      if (isFixed) fixed[r][c] = 1;
    }
  };
  const finder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setMod(r0 + r, c0 + c, dark ? 1 : 0);
      }
    }
  };
  finder(0, 0);
  finder(0, n - 7);
  finder(n - 7, 0);

  for (let i = 8; i < n - 8; i++) {
    setMod(6, i, i % 2 === 0);
    setMod(i, 6, i % 2 === 0);
  }
  setMod(n - 8, 8, 1);

  if (align.length) {
    for (const r of align) {
      for (const c of align) {
        if (fixed[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            setMod(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
          }
        }
      }
    }
  }

  // Reserve format info
  for (let i = 0; i < 9; i++) {
    if (!fixed[8][i]) setMod(8, i, 0);
    if (!fixed[i][8]) setMod(i, 8, 0);
  }
  for (let i = 0; i < 8; i++) {
    if (!fixed[8][n - 1 - i]) setMod(8, n - 1 - i, 0);
    if (!fixed[n - 1 - i][8]) setMod(n - 1 - i, 8, 0);
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const bitStream = [];
  for (const b of finalBytes) for (let i = 7; i >= 0; i--) bitStream.push((b >> i) & 1);
  let bi = 0;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    const up = ((n - 1 - col) / 2) % 2 === 0;
    for (let step = 0; step < n; step++) {
      const r = up ? n - 1 - step : step;
      for (const c of [col, col - 1]) {
        if (!fixed[r][c]) {
          const bit = bi < bitStream.length ? bitStream[bi++] : 0;
          grid[r][c] = bit ^ ((r + c) % 2 === 0 ? 1 : 0);
        }
      }
    }
  }

  // Format info for ECC-L (01) + Mask 0 (000) -> 01000, BCH + mask 101010000010010 = 111011111000100
  const fmt = 0b111011111000100;
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> i) & 1;
    // Copy 1 (top-left): (0..5,8), (7,8), (8,8), (8,7), (8,5..0)
    if (i < 6) setMod(i, 8, bit);
    else if (i < 8) setMod(i + 1, 8, bit);
    else if (i === 8) setMod(8, 7, bit);
    else setMod(8, 14 - i, bit);

    // Copy 2 (top-right & bottom-left): (8, n-1..n-8), (n-7..n-1, 8)
    if (i < 8) setMod(8, n - 1 - i, bit);
    else setMod(n - 15 + i, 8, bit);
  }

  let rects = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === 1) rects += `<rect x="${c + 4}" y="${r + 4}" width="1" height="1"/>`;
    }
  }
  const vb = n + 8;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="QR code for phone remote"><rect width="${vb}" height="${vb}" fill="#ffffff"/><g fill="#0f172a">${rects}</g></svg>`;
}
