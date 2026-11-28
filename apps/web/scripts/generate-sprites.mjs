// Regenerates the Forensic Graphic Noir SVG sprite set into public/sprites/.
// Usage (from apps/web): node scripts/generate-sprites.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'sprites');

const VOID = '#070709';
const PANEL = '#0F1014';
const RAISED = '#181A20';
const BONE = '#F4F0EA';
const RED = '#E62E25';
const SLATE = '#8A8782';
const DIM = '#3A3A3E';

function write(rel, width, height, body) {
  const file = join(OUT, rel);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">\n${body}\n</svg>\n`
  );
}

// ---------------------------------------------------------------- glyphs
// Monoline octagonal numerals/letters in a 20x28 box. Drawn as paths so that
// sprites never depend on installed fonts.
const GLYPHS = {
  0: 'M6 2H14L18 7V21L14 26H6L2 21V7Z',
  1: 'M5 7L11 2V26M5 26H17',
  2: 'M2 7L6 2H14L18 7V11L2 26H18',
  3: 'M2 2H18L9 12H14L18 16V22L14 26H6L2 22',
  4: 'M13 26V2L2 19H19',
  5: 'M17 2H4L3 13H13L18 17V22L13 26H6L2 22',
  6: 'M16 2H8L2 10V21L6 26H14L18 21V17L14 13H3',
  7: 'M2 2H18L7 26',
  8: 'M6 2H14L17 6V9L14 13H6L3 9V6ZM6 13H14L18 17V22L14 26H6L2 22V17Z',
  9: 'M4 26H12L18 18V7L14 2H6L2 7V11L6 15H17',
  J: 'M8 2H18M14 2V21L10 26H6L2 22',
  Q: 'M6 2H14L18 7V21L14 26H6L2 21V7ZM11 18L19 27',
  K: 'M3 2V26M17 2L3 16M8 11L18 26',
  A: 'M2 26L10 2L18 26M5 18H15',
};

/** Lays out a string of glyphs centred on (cx, cy) at the given cap height. */
function glyphRun(text, cx, cy, capHeight, color, strokeWidth = 3) {
  const scale = capHeight / 28;
  const advance = 23;
  const total = text.length * advance - 3;
  const x0 = cx - (total * scale) / 2;
  const y0 = cy - capHeight / 2;
  return [...text]
    .map(
      (ch, i) =>
        `<path d="${GLYPHS[ch]}" transform="translate(${(x0 + i * advance * scale).toFixed(2)} ${y0.toFixed(2)}) scale(${scale.toFixed(4)})" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="square" stroke-linejoin="miter"/>`
    )
    .join('');
}

const SUITS = {
  spades:
    'M16 2C16 2 3 13 3 20C3 24.5 6.5 26.5 9.5 26.5C12 26.5 13.8 25.3 15 23.5L13 30H19L17 23.5C18.2 25.3 20 26.5 22.5 26.5C25.5 26.5 29 24.5 29 20C29 13 16 2 16 2Z',
  hearts:
    'M16 29C16 29 3 19.5 3 10.5C3 6 6.5 3 10 3C13 3 15 5 16 7.5C17 5 19 3 22 3C25.5 3 29 6 29 10.5C29 19.5 16 29 16 29Z',
  diamonds: 'M16 2L27 16L16 30L5 16Z',
  clubs:
    'M16 3a6.5 6.5 0 0 1 5.2 10.4A6.5 6.5 0 1 1 18 23.2L19.5 30H12.5L14 23.2A6.5 6.5 0 1 1 10.8 13.4A6.5 6.5 0 0 1 16 3Z',
};

// ---------------------------------------------------------------- cards
function cards() {
  write(
    'cards/face.svg',
    100,
    140,
    `<rect x="0.5" y="0.5" width="99" height="139" rx="6" fill="${BONE}" stroke="${VOID}"/>
<rect x="5.5" y="5.5" width="89" height="129" rx="3" fill="none" stroke="${SLATE}" stroke-opacity="0.45"/>`
  );

  let hatch = '';
  for (let i = -140; i <= 100; i += 8) {
    hatch += `<path d="M${i} 140L${i + 140} 0" stroke="${BONE}" stroke-opacity="0.13"/>`;
  }
  write(
    'cards/back.svg',
    100,
    140,
    `<defs><clipPath id="c"><rect x="7" y="7" width="86" height="126" rx="2"/></clipPath></defs>
<rect x="0.5" y="0.5" width="99" height="139" rx="6" fill="${PANEL}" stroke="${BONE}" stroke-opacity="0.8"/>
<g clip-path="url(#c)">${hatch}</g>
<rect x="7" y="7" width="86" height="126" rx="2" fill="none" stroke="${BONE}" stroke-opacity="0.5"/>
<circle cx="50" cy="70" r="21" fill="${PANEL}" stroke="${RED}" stroke-width="1.5"/>
<circle cx="50" cy="70" r="15" fill="none" stroke="${BONE}" stroke-opacity="0.35"/>
<path d="M40 62L50 80L60 62" fill="none" stroke="${RED}" stroke-width="3" stroke-linecap="square"/>
<path d="M50 40V49M50 91V100M20 70H29M71 70H80" stroke="${BONE}" stroke-opacity="0.6"/>`
  );

  for (const [name, d] of Object.entries(SUITS)) {
    const color = name === 'hearts' || name === 'diamonds' ? RED : PANEL;
    write(`cards/suit-${name}.svg`, 32, 32, `<path d="${d}" fill="${color}"/>`);
  }

  for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A']) {
    for (const [tone, color] of [
      ['ink', PANEL],
      ['red', RED],
    ]) {
      write(`cards/rank-${rank}-${tone}.svg`, 48, 32, glyphRun(rank, 24, 16, 28, color, 3.4));
    }
  }
}

// ---------------------------------------------------------------- chips
function chips() {
  const styles = {
    10: { base: BONE, edge: PANEL, label: PANEL, ring: PANEL },
    25: { base: RED, edge: BONE, label: BONE, ring: BONE },
    100: { base: RAISED, edge: BONE, label: BONE, ring: BONE },
    500: { base: SLATE, edge: PANEL, label: VOID, ring: PANEL },
    1000: { base: VOID, edge: RED, label: BONE, ring: RED },
  };
  for (const [value, s] of Object.entries(styles)) {
    let ticks = '';
    for (let i = 0; i < 8; i++) {
      ticks += `<rect x="29" y="1.5" width="6" height="9" fill="${s.edge}" transform="rotate(${i * 45} 32 32)"/>`;
    }
    write(
      `chips/chip-${value}.svg`,
      64,
      64,
      `<circle cx="32" cy="32" r="31" fill="${s.base}" stroke="${BONE}" stroke-opacity="0.55"/>
${ticks}
<circle cx="32" cy="32" r="20" fill="${s.base}" stroke="${s.ring}" stroke-width="1"/>
<circle cx="32" cy="32" r="17" fill="none" stroke="${s.ring}" stroke-opacity="0.5" stroke-dasharray="2 3"/>
${glyphRun(value, 32, 32, value.length > 3 ? 9 : value.length > 2 ? 11 : 13, s.label, value.length > 3 ? 4.2 : 3.8)}`
    );
  }
}

// ---------------------------------------------------------------- tables
// Table tops are authored in grid units and projected with the same 2:1
// isometric matrix as the floor engine: screen = (gx - gy) * 32, (gx + gy) * 16.
const TABLE_W = 192;
const TABLE_H = 128;
const TOP_CX = 96;
const TOP_CY = 52;
const ISO = (dy = 0) => `matrix(32 16 -32 16 ${TOP_CX} ${TOP_CY + dy})`;

function extrudedTable(shapeFn, felt, extra = '') {
  let body = `<ellipse cx="96" cy="82" rx="70" ry="30" fill="#000" fill-opacity="0.55"/>
<path d="M86 56V80L96 86L106 80V56Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.35"/>`;
  for (let dy = 9; dy >= 1; dy -= 1) {
    body += `<g transform="${ISO(dy)}">${shapeFn(`fill="${VOID}" stroke="${dy === 9 ? SLATE : VOID}" stroke-width="${px(1)}"`)}</g>`;
  }
  body += `<g transform="${ISO(0)}">${shapeFn(`fill="${RAISED}" stroke="${BONE}" stroke-width="${px(1.2)}"`)}</g>`;
  body += `<g transform="${ISO(0)}">${felt}</g>${extra}`;
  return body;
}

function miniCard(x, y, rot) {
  return `<rect x="${x}" y="${y}" width="9" height="13" fill="${BONE}" stroke="${VOID}" transform="rotate(${rot} ${x + 4.5} ${y + 6.5})"/>`;
}

function miniChips(x, y, color) {
  let s = '';
  for (let i = 0; i < 4; i++) {
    s += `<ellipse cx="${x}" cy="${y - i * 2.5}" rx="6" ry="3" fill="${color}" stroke="${VOID}" stroke-width="0.8"/>`;
  }
  return s;
}

// Stroke widths are expressed in grid units (1 unit is about 36px) so every SVG
// renderer draws the same hairline without relying on vector-effect support.
const px = (n) => (n / 35.8).toFixed(4);
const nsStroke = (color, width = 1, extra = '') =>
  `fill="none" stroke="${color}" stroke-width="${px(width)}" ${extra}`;

function tables() {
  write(
    'tables/table-teen-patti.svg',
    TABLE_W,
    TABLE_H,
    extrudedTable(
      (attrs) => `<circle cx="0" cy="0" r="1.3" ${attrs}/>`,
      `<circle r="1.05" fill="${PANEL}"/><circle r="1.05" ${nsStroke(RED, 1.4)}/><circle r="0.45" ${nsStroke(BONE, 1, `stroke-opacity="0.4" stroke-dasharray="${px(3)} ${px(3)}"`)}/>`,
      `${miniCard(84, 45, -18)}${miniCard(92, 43, 0)}${miniCard(100, 45, 18)}${miniChips(72, 58, RED)}${miniChips(122, 58, BONE)}`
    )
  );

  write(
    'tables/table-poker.svg',
    TABLE_W,
    TABLE_H,
    extrudedTable(
      (attrs) => `<rect x="-1.6" y="-0.95" width="3.2" height="1.9" rx="0.95" ${attrs}/>`,
      `<rect x="-1.38" y="-0.73" width="2.76" height="1.46" rx="0.73" fill="${PANEL}"/><rect x="-1.38" y="-0.73" width="2.76" height="1.46" rx="0.73" ${nsStroke(BONE, 1, 'stroke-opacity="0.55"')}/><rect x="-0.9" y="-0.28" width="1.8" height="0.56" ${nsStroke(RED, 1.2)}/>`,
      `${miniCard(74, 40, 26)}${miniCard(83, 45, 26)}${miniCard(92, 49, 26)}${miniCard(101, 54, 26)}${miniCard(110, 58, 26)}${miniChips(118, 46, RED)}`
    )
  );

  const halfMoon = (r) => {
    const c = -0.3;
    const k = r * Math.SQRT1_2;
    return `M${(c + k).toFixed(3)} ${(c - k).toFixed(3)}A${r} ${r} 0 0 1 ${(c - k).toFixed(3)} ${(c + k).toFixed(3)}Z`;
  };
  write(
    'tables/table-blackjack.svg',
    TABLE_W,
    TABLE_H,
    extrudedTable(
      (attrs) => `<path d="${halfMoon(1.75)}" ${attrs}/>`,
      `<path d="${halfMoon(1.5)}" fill="${PANEL}"/><path d="${halfMoon(1.5)}" ${nsStroke(RED, 1.4)}/><path d="${halfMoon(0.8)}" ${nsStroke(BONE, 1, `stroke-opacity="0.35" stroke-dasharray="${px(3)} ${px(3)}"`)}/>`,
      `<path d="M80 38L102 27L112 32L90 43Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.6"/>${miniCard(86, 50, -10)}${miniCard(96, 50, 10)}${miniChips(74, 62, BONE)}${miniChips(96, 70, RED)}${miniChips(118, 62, BONE)}`
    )
  );

  write(
    'tables/slot-machine.svg',
    64,
    112,
    `<ellipse cx="32" cy="96" rx="28" ry="13" fill="#000" fill-opacity="0.55"/>
<path d="M8 30L32 42V108L8 96Z" fill="${PANEL}" stroke="${BONE}" stroke-opacity="0.6"/>
<path d="M56 30L32 42V108L56 96Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.45"/>
<path d="M32 18L56 30L32 42L8 30Z" fill="${RAISED}" stroke="${BONE}" stroke-opacity="0.7"/>
<path d="M11 40L29 49V68L11 59Z" fill="${BONE}"/>
<path d="M17 43V62M23 46V65" stroke="${PANEL}"/>
<path d="M12.5 49L15.5 50.5L13.5 57M18.5 52L21.5 53.5L19.5 60M24.5 55L27.5 56.5L25.5 63" fill="none" stroke="${RED}" stroke-width="1.4"/>
<path d="M11 72L29 81V86L11 77Z" fill="${RED}"/>
<path d="M13 86L27 93" stroke="${SLATE}"/>
<path d="M56 56H60V38" fill="none" stroke="${SLATE}" stroke-width="2"/>
<circle cx="60" cy="36" r="3.5" fill="${RED}"/>
<path d="M20 26V12L44 12V26L32 32Z" fill="${VOID}" stroke="${RED}"/>
${glyphRun('7', 32, 21, 11, BONE, 3.6)}`
  );

  write(
    'tables/stool.svg',
    32,
    32,
    `<ellipse cx="16" cy="23" rx="11" ry="5" fill="#000" fill-opacity="0.5"/>
<path d="M16 15V24" stroke="${SLATE}" stroke-width="3"/>
<ellipse cx="16" cy="15" rx="11" ry="5.5" fill="${VOID}" stroke="${SLATE}"/>
<ellipse cx="16" cy="12.5" rx="11" ry="5.5" fill="${RAISED}" stroke="${BONE}" stroke-opacity="0.7"/>`
  );

  write(
    'tables/rope-post.svg',
    16,
    40,
    `<ellipse cx="8" cy="36" rx="6" ry="3" fill="${RAISED}" stroke="${SLATE}"/>
<path d="M8 36V9" stroke="${SLATE}" stroke-width="2.4"/>
<circle cx="8" cy="7" r="3.5" fill="${BONE}"/>`
  );
}

// ---------------------------------------------------------------- avatars
const AVATARS = {
  inspector: {
    coat: '#2A2C33',
    head: `<circle cx="32" cy="26" r="10" fill="${BONE}"/>
<path d="M16 21Q32 15 48 21L47 23Q32 19 17 23Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.8"/>
<path d="M22 19L24 8Q32 12 40 8L42 19Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.8"/>
<path d="M22.6 16.5H41.4" stroke="${RED}" stroke-width="2.4"/>`,
    detail: `<path d="M24 38L32 50L40 38" fill="${BONE}"/><path d="M32 42L29 56L32 60L35 56Z" fill="${VOID}"/><path d="M20 62H44" stroke="${SLATE}" stroke-width="3"/>`,
  },
  widow: {
    coat: '#141519',
    head: `<path d="M19 26Q17 11 32 11Q47 11 45 26L47 42L39 34H25L17 42Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.7"/>
<ellipse cx="32" cy="27" rx="8.5" ry="10" fill="${BONE}"/>
<path d="M24 20Q34 16 40 24L40 18Q32 12 24 18Z" fill="${VOID}"/>
<path d="M28.5 32Q32 35 35.5 32Z" fill="${RED}" stroke="${RED}"/>`,
    detail: `<path d="M25 38L32 48L39 38Z" fill="${BONE}"/><circle cx="32" cy="48" r="2.6" fill="${RED}"/>`,
  },
  broker: {
    coat: '#1E2027',
    head: `<circle cx="32" cy="26" r="10" fill="${BONE}"/>
<path d="M21.5 24Q21 13 33 14Q43 15 42.5 25Q39 18 32 19Q26 19 21.5 24Z" fill="${VOID}" stroke="${SLATE}"/>
<path d="M25 25.5H30M34 25.5H39" stroke="${VOID}" stroke-width="2.4"/>`,
    detail: `<path d="M25 37L32 54L39 37Z" fill="${BONE}"/><path d="M30.5 39H33.5L35 52L32 56L29 52Z" fill="${RED}"/><path d="M40 46H46V50H40Z" fill="${BONE}"/>`,
  },
  drifter: {
    coat: '#33312F',
    head: `<circle cx="32" cy="26" r="10" fill="${BONE}"/>
<path d="M21 23Q22 12 33 13Q43 14 43 22L50 24L43 25H21Z" fill="${SLATE}" stroke="${VOID}"/>`,
    detail: `<path d="M23 34Q32 42 41 34L42 40Q32 47 22 40Z" fill="${RED}"/><path d="M36 42L40 58L34 56Z" fill="${RED}"/><path d="M24 52V68M40 52V68" stroke="${VOID}" stroke-width="1.6"/>`,
  },
  regular: {
    coat: '#26221D',
    head: `<circle cx="32" cy="26" r="10" fill="${BONE}"/>
<path d="M22 22Q24 12 32 13Q40 12 42 22Z" fill="${SLATE}"/>
<circle cx="28" cy="26" r="3" fill="none" stroke="${VOID}"/><circle cx="36" cy="26" r="3" fill="none" stroke="${VOID}"/><path d="M31 26H33" stroke="${VOID}"/>`,
    detail: `<path d="M26 37L32 46L38 37Z" fill="${BONE}"/><path d="M27 38L37 44V38L27 44Z" fill="${VOID}"/><circle cx="25" cy="50" r="2.5" fill="#B08D57"/>`,
  },
};

function avatars() {
  for (const [name, a] of Object.entries(AVATARS)) {
    const figure = `<path d="M24 68L23 88H30L32 72L34 88H41L40 68Z" fill="${VOID}" stroke="${BONE}" stroke-opacity="0.55"/>
<path d="M21 88H30V91H21ZM34 88H43V91H34Z" fill="${SLATE}"/>
<path d="M23 36Q32 33 41 36L47 44L49 66L43 68L42 54L44 74H20L22 54L21 68L15 66L17 44Z" fill="${a.coat}" stroke="${BONE}" stroke-opacity="0.8"/>
${a.detail}
${a.head}`;
    write(
      `avatars/avatar-${name}.svg`,
      64,
      96,
      `<ellipse cx="32" cy="90" rx="17" ry="5" fill="#000" fill-opacity="0.55"/>\n${figure}`
    );
    write(
      `avatars/token-${name}.svg`,
      64,
      64,
      `<defs><clipPath id="t"><circle cx="32" cy="32" r="29"/></clipPath></defs>
<circle cx="32" cy="32" r="31" fill="${PANEL}" stroke="${BONE}" stroke-opacity="0.7"/>
<g clip-path="url(#t)"><g transform="translate(-9.6 -3) scale(1.3)">${figure}</g></g>
<circle cx="32" cy="32" r="29" fill="none" stroke="${DIM}"/>`
    );
  }
}

// ---------------------------------------------------------------- slot reels
function slotSymbols() {
  const symbols = {
    'velvet-7': `<path d="M14 12H50L28 54H17L36 22H14Z" fill="${RED}" stroke="${PANEL}" stroke-width="2"/>`,
    'wild-noir': `<circle cx="32" cy="32" r="23" fill="${PANEL}"/><circle cx="32" cy="32" r="18" fill="none" stroke="${RED}" stroke-width="2"/>
<path d="M17 24L24 43L32 28L40 43L47 24" fill="none" stroke="${BONE}" stroke-width="3.5" stroke-linecap="square"/>`,
    diamond: `<path d="M18 14H46L58 28L32 54L6 28Z" fill="none" stroke="${PANEL}" stroke-width="3"/>
<path d="M6 28H58M18 14L24 28L32 54L40 28L46 14M24 28L32 14L40 28" fill="none" stroke="${PANEL}" stroke-width="1.6"/>`,
    champagne: `<path d="M22 8H42L39 28Q37 36 32 36Q27 36 25 28Z" fill="none" stroke="${PANEL}" stroke-width="3"/>
<path d="M32 36V54M22 55H42" stroke="${PANEL}" stroke-width="3"/><path d="M24 20H40L39 28Q37 34 32 34Q27 34 25 28Z" fill="${SLATE}"/>
<circle cx="29" cy="16" r="1.6" fill="${PANEL}"/><circle cx="35" cy="13" r="1.2" fill="${PANEL}"/>`,
    cigar: `<path d="M8 44L44 28L50 38L14 54Z" fill="${PANEL}"/><path d="M36 31.5L42 41.5" stroke="${RED}" stroke-width="5"/>
<path d="M44 28L50 38L56 35L50 25Z" fill="${SLATE}"/><path d="M52 22Q46 16 52 12Q58 8 52 4" fill="none" stroke="${SLATE}" stroke-width="2"/>`,
    cherry: `<path d="M22 40Q26 18 46 10M42 42Q40 24 46 10" fill="none" stroke="${PANEL}" stroke-width="3"/>
<circle cx="21" cy="44" r="11" fill="${RED}" stroke="${PANEL}" stroke-width="2"/><circle cx="43" cy="46" r="11" fill="${RED}" stroke="${PANEL}" stroke-width="2"/>
<circle cx="17" cy="40" r="2.4" fill="${BONE}"/><circle cx="39" cy="42" r="2.4" fill="${BONE}"/>`,
  };
  for (const [name, body] of Object.entries(symbols)) {
    write(`slots/${name}.svg`, 64, 64, body);
  }
}

cards();
chips();
tables();
avatars();
slotSymbols();
console.log(`Sprites written to ${OUT}`);
