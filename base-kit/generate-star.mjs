import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { cap1Design, generateCap1 } from './CAP1/generate-cap1.mjs';
import { SHIM_REFERENCE, shimDesign, generateShims } from './SHIMS/generate-shims.mjs';
import { currentSideView } from './current-side-view.mjs';

const OUT = path.dirname(fileURLToPath(import.meta.url));
const boreArg = process.argv.find(arg => arg.startsWith('--bearing-bore='));
const BORE = boreArg ? Number(boreArg.split('=')[1]) : 22;
assert(Number.isFinite(BORE) && BORE >= 21.5 && BORE <= 22.5, 'Bearing bore must be 21.5 to 22.5 mm.');
const thicknessArg = process.argv.find(arg => arg.startsWith('--plywood-thickness='));
const THICKNESS = thicknessArg ? Number(thicknessArg.split('=')[1]) : 3;
assert(Number.isFinite(THICKNESS) && THICKNESS >= 2.8 && THICKNESS <= 3.3,
  'Measured plywood thickness must be 2.8 to 3.3 mm.');
const REVISION = 'IR3-single-bearing-cores';
const MOUNT_REVISION = 'IR4-cross-bolt-handle';
const handleArg = process.argv.find(arg => arg.startsWith('--handle-diameter='));
const HANDLE_DIAMETER = handleArg ? Number(handleArg.split('=')[1]) : 1.13 * 25.4;
assert(Number.isFinite(HANDLE_DIAMETER) && HANDLE_DIAMETER >= 25 && HANDLE_DIAMETER <= 32,
  'Measured maximum handle diameter must be 25 to 32 mm; otherwise review the mount.');
const HANDLE_LENGTH = 57 * 25.4;
const FLAT_DEPTH = 3;
const FLAT_LENGTH = 24;
const HANDLE_HOLE_FROM_END = 40;
const WASHER_ID = 8.4;
const WASHER_OD = 16;
const WASHER_THICKNESS = 1.6;
const BOLT_LENGTH = 100;
const BOLT_HEAD_HEIGHT = 5.3;
const BOLT_AF = 13;
const NOMINAL_SMOOTH_SHANK = 78;
const THREAD_PITCH = 1.25;
const NUT_HEIGHT = 8;
const COVER_OD = 20.6;
const COVER_ID = 16.6;
const widthArg = process.argv.find(arg => arg.startsWith('--bearing-width='));
const BEARING_WIDTH = widthArg ? Number(widthArg.split('=')[1]) : SHIM_REFERENCE.bearingWidthMm;
assert(Number.isFinite(BEARING_WIDTH) && BEARING_WIDTH >= 6.5 && BEARING_WIDTH <= 7.5,
  'Measured bearing width must be 6.5 to 7.5 mm; otherwise review the assembly.');
const SHIM = shimDesign({ plywoodThicknessMm: THICKNESS, bearingWidthMm: BEARING_WIDTH });
const INTER_ROTOR_GAP = 12;
const FRONT_FASTENER_PROJECTION = 3;
const REAR_FASTENER_PROJECTION = 4;
const W = 498;
const H = 304.8;
const RED = '#ff0000';
const BLUE = '#0000ff';
const parts = [];
const sheets = [];
const n = v => Number(v.toFixed(4));
const fmt = v => String(n(v));
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
const mul = (a, k) => [a[0] * k, a[1] * k];
const rad = d => d * Math.PI / 180;
const polar = (r, a) => [r * Math.sin(rad(a)), -r * Math.cos(rad(a))];
const transform = (p, x, y, angle = 0) => {
  const c = Math.cos(rad(angle));
  const s = Math.sin(rad(angle));
  return [n(x + p[0] * c + p[1] * s), n(y + p[0] * s - p[1] * c)];
};
const poly = points => ({ type: 'polygon', points: points.map(p => p.map(n)) });
const circle = (x, y, r) => ({ type: 'circle', x: n(x), y: n(y), r: n(r) });
const pointsOf = shape => shape.type === 'polygon' ? shape.points :
  Array.from({ length: 192 }, (_, i) => [
    shape.x + shape.r * Math.cos(2 * Math.PI * i / 192),
    shape.y + shape.r * Math.sin(2 * Math.PI * i / 192),
  ]);
const moveShape = (shape, x, y, angle = 0) => {
  if (shape.type === 'circle') {
    const [cx, cy] = transform([shape.x, shape.y], x, y, angle);
    return circle(cx, cy, shape.r);
  }
  return poly(shape.points.map(p => transform(p, x, y, angle)));
};
const dPath = (points, close = true) => points.map((p, i) =>
  `${i ? 'L' : 'M'}${fmt(p[0])},${fmt(p[1])}`).join(' ') + (close ? ' Z' : '');
const svgShape = shape => shape.type === 'circle' ?
  `<circle cx="${fmt(shape.x)}" cy="${fmt(shape.y)}" r="${fmt(shape.r)}"/>` :
  `<path d="${dPath(shape.points)}"/>`;
const compound = shape => shape.type === 'polygon' ? dPath(shape.points) :
  `M${fmt(shape.x - shape.r)},${fmt(shape.y)} a${fmt(shape.r)},${fmt(shape.r)} 0 1,0 ${fmt(2 * shape.r)},0 a${fmt(shape.r)},${fmt(shape.r)} 0 1,0 ${fmt(-2 * shape.r)},0 Z`;
const lineSvg = points => `<path d="${dPath(points, false)}"/>`;
const segments = pts => pts.map((p, i) => [p, pts[(i + 1) % pts.length]]);

function leaf(a, b, width) {
  const length = dist(a, b);
  const normal = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  const edge = (t, sign) => add(add(mul(a, 1 - t), mul(b, t)),
    mul(normal, sign * width / 2 * Math.sin(Math.PI * t)));
  return poly([
    ...Array.from({ length: 13 }, (_, i) => edge(i / 12, 1)),
    ...Array.from({ length: 11 }, (_, i) => edge((11 - i) / 12, -1)),
  ]);
}

function flowerHoles() {
  const holes = [
    poly([[-18, 154], [-16, 166], [-8, 173], [8, 173], [16, 166],
      [18, 154], [8, 158], [0, 149], [-8, 158]]),
    poly([[-2, 181], [-2, 245], [0, 248], [2, 245], [2, 181]]),
  ];
  for (const sign of [-1, 1]) {
    holes.push(leaf([sign * 8, 180], [sign * 32, 194], 9));
    holes.push(leaf([sign * 8, 202], [sign * 25, 217], 8));
    holes.push(leaf([sign * 8, 224], [sign * 17, 239], 6.5));
    holes.push(poly([[sign * 27, 154], [sign * 30, 165], [sign * 36, 172],
      [sign * 42, 166], [sign * 40, 153], [sign * 34, 158]]));
  }
  return holes;
}

const boltHoles = () => [[-25, -25], [25, -25], [25, 25], [-25, 25]]
  .map(([x, y]) => circle(x, y, 1.7));
const hubHoles = bore => [circle(0, 0, bore / 2), ...boltHoles()];
const blueOuter = poly([[-34, 90], [-60, 147], [-8, 275], [8, 275], [60, 147], [34, 90]]);
const goldOuter = poly([[-18, 70], [-24, 108], [-49, 121], [-7, 244],
  [7, 244], [49, 121], [24, 108], [18, 70]]);
const blueHoles = [...flowerHoles(), circle(0, 262, 1.75)];
const goldHoles = [
  ...flowerHoles().map(h => poly(h.points.map(([x, y]) => [x * 0.8, 125 + (y - 149) * 0.82]))),
  circle(0, 230, 1.75),
];

const glyphs = {
  '0': ['ab', 'bc', 'cd', 'de', 'ef', 'fa'],
  '1': ['bc', 'cd'], '2': ['ab', 'bc', 'fg', 'fe', 'ed'],
  '3': ['ab', 'bc', 'fg', 'cd', 'de'], '4': ['fa', 'fg', 'bc', 'cd'],
  '5': ['ab', 'af', 'fg', 'cd', 'de'], '6': ['ab', 'af', 'fg', 'fe', 'ed', 'dc'],
  '7': ['ab', 'bc', 'cd'], '8': ['ab', 'bc', 'cd', 'de', 'ef', 'fa', 'fg'],
  '9': ['ab', 'bc', 'cd', 'de', 'fa', 'fg'],
};
const vertices = { a: [0, 0], b: [1, 0], c: [1, 1], d: [1, 2],
  e: [0, 2], f: [0, 1], g: [1, 1] };
function numberLines(text, x, y, height = 5) {
  const lines = [];
  let cursor = x;
  for (const char of text) {
    if (char === '.') {
      lines.push([[cursor, y + height], [cursor + 0.35, y + height]]);
      cursor += height * 0.3;
      continue;
    }
    for (const segment of glyphs[char] ?? []) {
      lines.push([...segment].map(k => [cursor + vertices[k][0] * height / 2,
        y + vertices[k][1] * height / 2]));
    }
    cursor += height * 0.75;
  }
  return lines;
}

function rootGuides(outer, radius, rotation = 0) {
  const pts = outer.points;
  const leftStart = pts[0];
  const leftEnd = pts[1];
  const rightStart = pts.at(-1);
  const rightEnd = pts.at(-2);
  const trim = (a, b) => {
    let lo = 0, hi = 1;
    for (let i = 0; i < 40; i++) {
      const t = (lo + hi) / 2;
      const p = add(mul(a, 1 - t), mul(b, t));
      if (Math.hypot(...p) < radius) lo = t; else hi = t;
    }
    return add(mul(a, 1 - lo), mul(b, lo));
  };
  return Array.from({ length: 8 }, (_, i) =>
    [trim(leftStart, leftEnd), leftStart, rightStart, trim(rightStart, rightEnd)]
      .map(p => transform(p, 0, 0, rotation + i * 45)));
}

function starEngraving() {
  const outline = [];
  for (let i = 0; i < 16; i++) {
    const radius = i % 2 ? 13 : i % 4 === 0 ? (i % 8 === 0 ? 59 : 45) : 29;
    outline.push(polar(radius, i * 22.5));
  }
  const lines = [[...outline, outline[0]]];
  for (let i = 0; i < 8; i++) {
    lines.push([polar(10, i * 45), polar(i % 2 ? 24 : 38, i * 45)]);
  }
  lines.push(Array.from({ length: 129 }, (_, i) => polar(67, i * 360 / 128)));
  for (const angle of [22.5, 67.5, 112.5, 157.5, 202.5, 247.5, 292.5, 337.5]) {
    const [x, y] = polar(52, angle);
    lines.push([[x - 2.5, y], [x + 2.5, y]], [[x, y - 2.5], [x, y + 2.5]]);
  }
  return lines;
}

function makePart(id, name, outer, holes = [], engrave = [], fill = '#d7b05d', rotor = null) {
  const part = { id, name, outer, holes, engrave, fill, rotor };
  parts.push(part);
  return part;
}
const B = makePart('B', 'Blue rear ray', blueOuter, blueHoles, [], '#145d99', 'blue');
const G = makePart('G', 'Gold front ray', goldOuter, goldHoles, [], '#e6b849', 'gold');
const H1 = makePart('H1', 'Blue front root cover', circle(0, 0, 142),
  hubHoles(BORE), [], '#145d99', 'blue');
const H2 = makePart('H2', 'Blue rear plate with ray glue guides', circle(0, 0, 142),
  hubHoles(BORE), rootGuides(blueOuter, 140), '#145d99', 'blue');
const C1 = makePart('C1', 'Blue central infill', circle(0, 0, 87),
  hubHoles(BORE), [], '#145d99', 'blue');
const C2 = makePart('C2', 'Gold central infill', circle(0, 0, 67), hubHoles(BORE), [], '#e6b849', 'gold');
const windows = Array.from({ length: 8 }, (_, i) =>
  poly([polar(89, i * 45), polar(108, i * 45 - 6), polar(108, i * 45 + 6)]));
const GH = makePart('GH', 'Gold rear window plate with ray glue guides', circle(0, 0, 115),
  [...hubHoles(BORE), ...windows], rootGuides(goldOuter, 113, 22.5), '#e6b849', 'gold');
const F = makePart('F', 'Gold front window ring', circle(0, 0, 115),
  [...hubHoles(BORE), ...windows], [], '#e6b849', 'gold');
const M = makePart('M', 'Bethlehem-star medallion and gold front bearing retainer', circle(0, 0, 72),
  hubHoles(18), starEngraving(), '#12375c', 'gold');
const T = makePart('T', 'Bearing outer-race retainer', circle(0, 0, 45), hubHoles(18), [], '#bc955d');
const couponDiameters = Array.from({ length: 8 }, (_, i) => n(21.6 + i * 0.1));
const couponPositions = couponDiameters.map((d, i) => [24 + (i % 2) * 46, 22 + Math.floor(i / 2) * 39, d]);
const Q = makePart('Q', 'Bearing fit coupon, cut first', poly([[0, 0], [94, 0], [94, 164], [0, 164]]),
  couponPositions.map(([x, y, d]) => circle(x, 164 - y, d / 2)),
  couponPositions.flatMap(([x, y, d]) => numberLines(d.toFixed(1), x - 6.5, y + 15, 4.5)
    .map(line => line.map(([px, py]) => [px, 164 - py]))), '#bc955d');

const place = (part, x, y, angle = 0, name = part.id, rotor = part.rotor) => ({
  part, x, y, angle, name, rotor,
  outer: moveShape(part.outer, x, y, angle),
  holes: part.holes.map(h => moveShape(h, x, y, angle)),
  engrave: part.engrave.map(line => line.map(p => transform(p, x, y, angle))),
});
for (let i = 0; i < 2; i++) {
  sheets.push({
    name: `sheet-0${i + 1}-rays.svg`,
    description: `Sheet ${i + 1}: four blue rays B, two gold rays G; ${i === 0 ? 'blue retainers BT1, BT2' : 'gold rear retainer GT1'}. Cut once.`,
    items: [
      place(B, 65, 280, 0, `B${i * 4 + 1}`),
      place(B, 163, -85, 180, `B${i * 4 + 2}`),
      place(B, 261, 280, 0, `B${i * 4 + 3}`),
      place(B, 359, -85, 180, `B${i * 4 + 4}`),
      place(G, -65, 245.8, 90, `G${i * 2 + 1}`),
      place(G, 114, 245.8, 90, `G${i * 2 + 2}`),
      ...(i === 0 ? [place(T, 448, 145, 0, 'BT1', 'blue'), place(T, 448, 245, 0, 'BT2', 'blue')] :
        [place(T, 448, 145, 0, 'GT1', 'gold')]),
    ],
  });
}
sheets.push({
  name: 'sheet-03-gold-rays.svg',
  description: 'Four remaining gold rays G5-G8. Cut once.',
  items: [place(G, -65, 60, 90, 'G5'), place(G, 114, 60, 90, 'G6'),
    place(G, -65, 175, 90, 'G7'), place(G, 114, 175, 90, 'G8')],
});
sheets.push({
  name: 'sheet-04-blue-back-and-gold-center.svg',
  description: 'Blue rear plate H2; gold medallion/front retainer M and infill C2.',
  items: [place(H2, 147, 152.4), place(M, 353, 77), place(C2, 354, 228)],
});
sheets.push({
  name: 'sheet-05-blue-front-and-infill.svg',
  description: 'Blue front root cover H1 and infill C1.',
  items: [place(H1, 147, 152.4), place(C1, 390, 96)],
});
sheets.push({
  name: 'sheet-06-gold-window-plates.svg',
  description: 'Gold front window plate F and rear window plate GH.',
  items: [place(F, 120, 120), place(GH, 378, 184.8)],
});
const couponSheet = {
  name: '00-bearing-fit-coupon.svg', description: 'Cut this coupon before cutting the six bearing-seat openings in the two structural cores.',
  width: 104, height: 174, items: [place(Q, 5, 169)],
};

function writeCutSvg(sheet) {
  const width = sheet.width ?? W;
  const height = sheet.height ?? H;
  const cuts = sheet.items.map(item => `<g id="cut-${item.name}" data-rotor="${item.rotor ?? 'test'}">\n${[
    ...item.holes.map(svgShape), svgShape(item.outer),
  ].join('\n')}\n</g>`).join('\n');
  const engravings = sheet.items.filter(p => p.engrave.length)
    .map(p => `<g id="engrave-${p.name}">${p.engrave.map(lineSvg).join('')}</g>`).join('\n');
  const content = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">
<title>${esc(sheet.name)}</title>
<desc>${REVISION}. ${esc(sheet.description)} TWO INDEPENDENT ROTORS: never glue or bolt blue to gold. All dimensions in millimeters, scale 1:1. RED #ff0000 = through cut; BLUE #0000ff = line engrave. Engrave first, interior cuts next, outlines last. Centerlines, no kerf compensation. Plywood calculation thickness ${THICKNESS} mm; measure actual material. Bearing pocket ${BORE} mm nominal; calibrate first. No sheet border or labels are cut.</desc>
<g id="ENGRAVE-BLUE" fill="none" stroke="${BLUE}" stroke-width="0.15" stroke-linecap="round" stroke-linejoin="round">
${engravings}
</g>
<g id="CUT-RED" fill="none" stroke="${RED}" stroke-width="0.1">
${cuts}
</g>
</svg>
`;
  fs.writeFileSync(path.join(OUT, sheet.name), content);
}

function previewPart(item) {
  return `<path d="${[item.outer, ...item.holes].map(compound).join(' ')}" fill="${item.part.fill}" fill-rule="evenodd" stroke="#573d22" stroke-width="0.45"/>` +
    `<g fill="none" stroke="${item.part.id === 'M' ? '#f5d477' : '#275077'}" stroke-width="${item.part.id === 'M' ? '1.0' : '0.2'}">${item.engrave.map(lineSvg).join('')}</g>`;
}
function assemblySvg() {
  const cx = 320, cy = 315;
  const blueItems = [place(H2, cx, cy)];
  const goldItems = [place(GH, cx, cy)];
  for (let i = 0; i < 8; i++) {
    blueItems.push(place(B, cx, cy, i * 45));
    goldItems.push(place(G, cx, cy, 22.5 + i * 45));
  }
  blueItems.push(place(C1, cx, cy), place(H1, cx, cy), place(T, cx, cy, 0, 'BT2', 'blue'));
  goldItems.push(place(C2, cx, cy), place(F, cx, cy), place(M, cx, cy));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="640mm" height="608mm" viewBox="0 0 640 608">
<title>IR4: independently rotating Christmas stars with fixed TPU front cover</title>
<desc>Scale 1:1 in the standalone SVG. 550 by 550 mm initial display envelope. Separate blue and gold rotors on a fixed axle; the starting 22.5-degree ray offset is not mechanically locked. The axle has nominal 8 mm diameter. A stationary 20.6 mm TPU decorative cover hides the front nut; it is not attached to either star. CAD and STL are included; physical fit and retention require a prototype. Front projection only; use the side view for axial spacing. Preview, NOT a cut file.</desc>
<rect width="640" height="608" fill="#f3efe7"/>
<g id="blue-rotor">${blueItems.map(previewPart).join('\n')}</g>
<g id="gold-rotor">${goldItems.map(previewPart).join('\n')}</g>
<circle id="fixed-axle-front" cx="${cx}" cy="${cy}" r="4" fill="#454b50"/>
<circle id="printed-cover-front" cx="${cx}" cy="${cy}" r="${COVER_OD / 2}" fill="#145d99" stroke="#f5d477" stroke-width=".5"/>
<g fill="#534638" font-family="Arial,sans-serif" text-anchor="middle">
<text x="320" y="20" font-size="12">TWO INDEPENDENT ROTORS - IR4 HANDLE MOUNT</text>
<text x="320" y="599" font-size="10">Scale 1:1 SVG | 550 mm initial display | fixed TPU cover prototype shown | NOT a cut file</text>
</g>
</svg>`;
}

function sheetPreview(sheet) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" aria-label="${esc(sheet.description)}">
<rect x="0" y="0" width="${W}" height="${H}" rx="2" fill="#f5e6ca"/>
${sheet.items.map(previewPart).join('')}
<g font-family="Arial,sans-serif" font-size="5" fill="#201a14">
${sheet.items.map(item => {
  const pts = pointsOf(item.outer);
  const x = Math.min(...pts.map(p => p[0]));
  const y = Math.max(...pts.map(p => p[1]));
  return `<text x="${fmt(x + 2)}" y="${fmt(Math.min(y + 6, H - 2))}">${item.name}</text>`;
}).join('')}
</g></svg>`;
}

function mechanism(t) {
  const center = 2.5 * t, halfBearing = BEARING_WIDTH / 2;
  const blueEnd = 5 * t;
  const goldStart = blueEnd + INTER_ROTOR_GAP;
  const goldEnd = goldStart + 5 * t;
  return {
    thicknessMm: t, bearingCount: 2, bearingsPerRotor: 1,
    bearingWidthMm: BEARING_WIDTH, bearingPocketLengthMm: n(3 * t),
    outerRaceShimPerFaceMm: n((3 * t - BEARING_WIDTH) / 2), outerRaceShimFaces: 4,
    blueBodyEndZMm: n(blueEnd), goldStartZMm: n(goldStart), goldBodyEndZMm: n(goldEnd),
    blueEnvelopeZMm: [-REAR_FASTENER_PROJECTION, n(blueEnd + FRONT_FASTENER_PROJECTION)],
    goldEnvelopeZMm: [n(goldStart - REAR_FASTENER_PROJECTION), n(goldEnd + FRONT_FASTENER_PROJECTION)],
    blueBearingFacesZMm: [n(center - halfBearing), n(center + halfBearing)],
    goldBearingFacesZMm: [n(goldStart + center - halfBearing), n(goldStart + center + halfBearing)],
    interRotorWoodGapMm: INTER_ROTOR_GAP,
    starFaceGapMm: n(INTER_ROTOR_GAP + 2 * t),
    minimumAllAngleClearanceMm: INTER_ROTOR_GAP - FRONT_FASTENER_PROJECTION - REAR_FASTENER_PROJECTION,
    maximumFrontFastenerProjectionMm: FRONT_FASTENER_PROJECTION,
    maximumRearFastenerProjectionMm: REAR_FASTENER_PROJECTION,
    stationaryWasherFacesZMm: [-11, n(goldEnd + 6)],
    stationaryWasherFaceSpanMm: n(goldEnd + 17),
    sleevesMm: {
      rear: n(11 + center - halfBearing),
      betweenRotors: n(goldStart - BEARING_WIDTH),
      front: n(6 + center - halfBearing),
    },
  };
}

function handleMount(m) {
  const seatThickness = HANDLE_DIAMETER - 2 * FLAT_DEPTH;
  const seatWidth = 2 * Math.sqrt(HANDLE_DIAMETER * FLAT_DEPTH - FLAT_DEPTH ** 2);
  const rearWasher = [m.stationaryWasherFacesZMm[0] - WASHER_THICKNESS, m.stationaryWasherFacesZMm[0]];
  const handle = [rearWasher[0] - seatThickness, rearWasher[0]];
  const headWasher = [handle[0] - WASHER_THICKNESS, handle[0]];
  const frontWasher = [m.stationaryWasherFacesZMm[1], m.stationaryWasherFacesZMm[1] + WASHER_THICKNESS];
  const nut = [frontWasher[1], frontWasher[1] + NUT_HEIGHT];
  const axle = [headWasher[0], headWasher[0] + BOLT_LENGTH];
  const lastBearing = m.goldBearingFacesZMm[1] - axle[0];
  const nutSeat = nut[0] - axle[0];
  const protrusion = axle[1] - nut[1];
  const handleFront = handle[1] + FLAT_DEPTH;
  assert(seatWidth >= WASHER_OD + .5, 'Handle flats do not fully support the 16 mm washers.');
  assert(lastBearing + .5 <= NOMINAL_SMOOTH_SHANK,
    'Nominal smooth shank does not cover both bearings. Review the measured mount and axle.');
  assert(nutSeat >= NOMINAL_SMOOTH_SHANK + 2 * THREAD_PITCH,
    'Nut may bottom on the smooth shank. Review the mount and actual thread transition.');
  assert(protrusion >= THREAD_PITCH, 'Bolt must project at least one pitch beyond the full nut.');
  const clearance = m.blueEnvelopeZMm[0] - handleFront;
  assert(clearance >= 5, 'The unflattened handle approaches the rear rotating envelope.');
  return {
    status: 'nominal-geometry-passed-physical-fit-pending',
    handleLengthMm: n(HANDLE_LENGTH), maximumHandleDiameterMm: n(HANDLE_DIAMETER),
    flatDepthEachMm: FLAT_DEPTH, flatLengthMm: FLAT_LENGTH,
    seatToSeatMm: n(seatThickness), flatWidthMm: n(seatWidth),
    crossHoleDiameterMm: 8.5, holeFromUntaperedEndMm: HANDLE_HOLE_FROM_END,
    minimumHandleEnvelopeClearanceMm: n(clearance),
    boltLengthUnderHeadMm: BOLT_LENGTH, nominalSmoothShankMm: NOMINAL_SMOOTH_SHANK,
    supplierThreadLengthMm: 22, supplierThreadLengthToleranceMm: 3,
    pitchMm: THREAD_PITCH, nutHeightMm: NUT_HEIGHT,
    washerCount: 3, washerIdMm: WASHER_ID, washerOdMm: WASHER_OD, washerThicknessMm: WASHER_THICKNESS,
    headRangeZMm: [n(axle[0] - BOLT_HEAD_HEIGHT), n(axle[0])],
    headWasherRangeZMm: headWasher.map(n), rearWasherRangeZMm: rearWasher.map(n),
    handleSeatRangeZMm: handle.map(n),
    handleFullRangeZMm: [n(handle[0] - FLAT_DEPTH), n(handleFront)],
    frontWasherRangeZMm: frontWasher.map(n), nutRangeZMm: nut.map(n), axleRangeZMm: axle.map(n),
    nominalThreadStartZMm: n(axle[0] + NOMINAL_SMOOTH_SHANK),
    lastBearingDistanceFromHeadMm: n(lastBearing), nutSeatDistanceFromHeadMm: n(nutSeat),
    measuredSmoothShankAcceptanceMm: [n(lastBearing + .5), n(nutSeat - 2 * THREAD_PITCH)],
    frontThreadProjectionMm: n(protrusion),
    coverRangeZMm: [n(frontWasher[0] - .6), n(axle[1] + 1.5 + 2)],
    coverOdMm: COVER_OD, coverNominalCavityIdMm: COVER_ID,
    coverStatus: 'TPU-prototype-CAD-and-STL-supplied-physical-fit-pending',
    caveat: 'Use actual washer seats, stock stacks and bolt measurements. Supplier thread-length tolerance can put a bearing on threads; screen the actual bolt. A smooth bolt shank is not a verified precision bearing journal. Cover retention, fit and mounting strength are untested.',
  };
}

function layerRange(item, t) {
  assert(item.rotor === 'blue' || item.rotor === 'gold', `Missing rotor owner: ${item.name}`);
  const offset = item.rotor === 'gold' ? 5 * t + INTER_ROTOR_GAP : 0;
  let range;
  if (item.part === T) {
    assert(/^(BT[12]|GT1)$/.test(item.name), `Invalid retainer ID: ${item.name}`);
    range = item.name.endsWith('1') ? [0, t] : [4 * t, 5 * t];
  } else if (item.part === H2 || item.part === GH) range = [t, 2 * t];
  else if ([B, C1, G, C2].includes(item.part)) range = [2 * t, 3 * t];
  else if (item.part === H1 || item.part === F) range = [3 * t, 4 * t];
  else if (item.part === M) range = [4 * t, 5 * t];
  else assert.fail(`Unmodeled axial layer: ${item.name}`);
  return range.map(z => n(offset + z));
}

function rotorLayers(rotor, t) {
  const layers = new Map();
  for (const item of production.filter(item => item.rotor === rotor)) {
    const range = layerRange(item, t);
    const key = range.join(',');
    if (!layers.has(key)) layers.set(key, { range, items: [] });
    layers.get(key).items.push(item);
  }
  return [...layers.values()].sort((a, b) => a.range[0] - b.range[0]).map(layer => {
    const ids = layer.items.map(item => item.name).sort((a, b) =>
      a.localeCompare(b, 'en', { numeric: true }));
    const part = layer.items[0].part;
    const rayLayer = layer.items.some(item => item.part === B || item.part === G);
    const gold = rotor === 'gold';
    return {
      ...layer, ids,
      label: rayLayer ? `${gold ? 'G1-G8 + C2' : 'B1-B8 + C1'}` : ids[0],
      caption: rayLayer ? 'One ray/infill plane' :
        part === T ? (ids[0].endsWith('1') ? 'Rear retainer' : 'Front retainer') :
        part === H2 || part === GH ? 'Rear plate' :
        part === H1 ? 'Front root cover' :
        part === F ? 'Front window plate' : 'Medallion/front retainer',
      radius: Math.max(...layer.items.flatMap(item =>
        pointsOf(item.part.outer).map(p => Math.hypot(...p)))),
      bore: rayLayer ? BORE : part.holes[0].r * 2,
      fill: part === M ? '#12375c' : gold ? '#dfb03e' : '#145d99',
    };
  });
}

function sideViewSvg() {
  const m = mechanism(THICKNESS);
  const mount = handleMount(m);
  const t = THICKNESS;
  const blueLayers = rotorLayers('blue', t), goldLayers = rotorLayers('gold', t);
  const hardware = [
    { id: 'BH', range: mount.headRangeZMm, radius: BOLT_AF / 2, bore: 0, fill: '#454b50' },
    { id: 'W1', range: mount.headWasherRangeZMm, radius: WASHER_OD / 2, bore: WASHER_ID, fill: '#69747d' },
    { id: 'W2', range: mount.rearWasherRangeZMm, radius: WASHER_OD / 2, bore: WASHER_ID, fill: '#69747d' },
    { id: 'S1', range: [m.stationaryWasherFacesZMm[0], m.blueBearingFacesZMm[0]], radius: 6, bore: 8.2, fill: '#23776b' },
    { id: 'BB1', range: m.blueBearingFacesZMm, radius: 10.97, bore: 8, fill: '#8898a7' },
    { id: 'S2', range: [m.blueBearingFacesZMm[1], m.goldBearingFacesZMm[0]], radius: 6, bore: 8.2, fill: '#bb3c31' },
    { id: 'GB1', range: m.goldBearingFacesZMm, radius: 10.97, bore: 8, fill: '#8898a7' },
    { id: 'S3', range: [m.goldBearingFacesZMm[1], m.stationaryWasherFacesZMm[1]], radius: 6, bore: 8.2, fill: '#76519a' },
    { id: 'W3', range: mount.frontWasherRangeZMm, radius: WASHER_OD / 2, bore: WASHER_ID, fill: '#69747d' },
    { id: 'N1', range: mount.nutRangeZMm, radius: BOLT_AF / 2, bore: 8, fill: '#69747d' },
  ];
  const block = (id, range, radius, bore, fill, detail = false, isHardware = false) => {
    const [a, b] = range;
    const outer = dPath([[a, -radius], [b, -radius], [b, radius], [a, radius]]);
    const inner = bore ? dPath([[a, -bore / 2], [b, -bore / 2], [b, bore / 2], [a, bore / 2]]) : '';
    return `<g data-model-id="${id}" data-model-z-mm="${range.join(' ')}" data-model-diameter-mm="${fmt(2 * radius)}"${detail && isHardware ? ` data-hardware-id="${id}"` : ''}>
<path d="${outer} ${inner}" fill="${fill}" fill-rule="evenodd" stroke="#544b40" stroke-width=".06"/>
</g>`;
  };
  const [poleRear, poleFront] = mount.handleFullRangeZMm;
  const [seatRear, seatFront] = mount.handleSeatRangeZMm;
  const poleOutline = [[poleRear, -40], [poleFront, -40], [poleFront, -12],
    [seatFront, -12], [seatFront, 12], [poleFront, 12], [poleFront, 55],
    [poleRear, 55], [poleRear, 12], [seatRear, 12], [seatRear, -12], [poleRear, -12]];
  const poleHole = [[seatRear, -4.25], [seatFront, -4.25], [seatFront, 4.25], [seatRear, 4.25]];
  const [coverBack, coverFront] = mount.coverRangeZMm;
  const cap = cap1Design(mount);
  const capSection = [1, -1].map(sign => dPath(cap.profileRZMm.map(([r, z]) => [coverBack + z, sign * r]))).join(' ');
  const assembly = detail => {
    const pieces = [`<g data-mount-id="handle-fragment"><path d="${dPath(poleOutline)} ${dPath(poleHole)}" fill="#d8b98a" fill-rule="evenodd" stroke="#866b46" stroke-width=".12"/>
<path d="M${fmt(poleRear)},52 l3,-2 l3,4 l3,-4 l3,4 l3,-4 l3,4 l3,-4 l3,4" fill="none" stroke="#866b46" stroke-width=".4"/></g>`];
    for (const [rotor, offset, layers, faces] of [
      ['blue', 0, blueLayers, m.blueBearingFacesZMm],
      ['gold', m.goldStartZMm, goldLayers, m.goldBearingFacesZMm],
    ]) {
      for (const [i, layer] of layers.entries()) {
        pieces.push(block(`${rotor}-layer-${i + 1}`, layer.range, layer.radius, layer.bore, layer.fill));
      }
      pieces.push(block(`${rotor}-rear-shim`, [offset + t, faces[0]], SHIM.outsideDiameterMm / 2, SHIM.insideDiameterMm, '#ae6a36'),
        block(`${rotor}-front-shim`, [faces[1], offset + 4 * t], SHIM.outsideDiameterMm / 2, SHIM.insideDiameterMm, '#ae6a36'));
    }
    for (const item of hardware) pieces.push(block(item.id, item.range, item.radius, item.bore, item.fill, detail, true));
    pieces.push(block('fixed-axle', mount.axleRangeZMm, 4, 0, '#454b50'));
    pieces.push(`<g data-model-id="CAP1" data-model-z-mm="${mount.coverRangeZMm.join(' ')}" data-model-diameter-mm="${COVER_OD}"${detail ? ' data-hardware-id="CAP1"' : ''}>
<path d="${capSection}" fill="#145d99" fill-rule="nonzero" stroke="#544b40" stroke-width=".06"/></g>`);
    const threads = [];
    for (let z = mount.nominalThreadStartZMm; z < mount.axleRangeZMm[1]; z += THREAD_PITCH) {
      threads.push(`M${fmt(z)},-3.8 l.6,7.6`);
    }
    pieces.push(`<path d="${threads.join(' ')}" stroke="#c4c9cc" stroke-width=".08" fill="none"/>`);
    return pieces.join('\n');
  };
  const detailX = z => 650 + z * 6;
  const detailY = 310;
  const dimension = (a, b, y, label, color = '#544b40') => {
    const x0 = detailX(a), x1 = detailX(b);
    return `<path d="M${fmt(x0)},${y - 9} V${y + 6} M${fmt(x1)},${y - 9} V${y + 6} M${fmt(x0)},${y} H${fmt(x1)}" fill="none" stroke="${color}" stroke-width="1.2"/>
<text x="${fmt((x0 + x1) / 2)}" y="${y + 24}" text-anchor="middle" font-size="17" fill="${color}">${esc(label)}</text>`;
  };
  const tags = [];
  for (const [rotor, layers, color] of [['blue', blueLayers, '#145d99'], ['gold', goldLayers, '#997019']]) {
    for (const [i, layer] of layers.entries()) {
      const x = detailX((layer.range[0] + layer.range[1]) / 2);
      tags.push(`<g aria-label="${rotor} layer ${i + 1}: ${esc(layer.label)}">
<path d="M${fmt(x)},154 V171" stroke="${color}"/>
<circle cx="${fmt(x)}" cy="147" r="7" fill="white" stroke="${color}"/>
<text x="${fmt(x)}" y="152" text-anchor="middle" font-size="13" fill="${color}">${i + 1}</text></g>`);
    }
  }
  const radius = Math.max(...blueLayers.map(layer => layer.radius));
  const washerTags = hardware.filter(item => /^W\d$/.test(item.id)).map(item => {
    const x = detailX((item.range[0] + item.range[1]) / 2);
    const labelX = item.id === 'W2' ? 525 : item.id === 'W3' ? 1010 : x;
    return `<path d="M${fmt(x)},358 V451 H${fmt(labelX)} V564" fill="none" stroke="#69747d"/>
<rect x="${fmt(labelX - 17)}" y="565" width="34" height="23" rx="3" fill="white" stroke="#69747d"/>
<text x="${fmt(labelX)}" y="582" text-anchor="middle" font-size="15" font-weight="bold">${item.id}</text>`;
  }).join('\n');
  const flatHalf = mount.seatToSeatMm / 2;
  const handleSection = pointsOf(circle(0, 0, HANDLE_DIAMETER / 2))
    .map(([x, y]) => [Math.max(-flatHalf, Math.min(flatHalf, x)), y]);
  const tableRows = blueLayers.map((blue, i) => {
    const gold = goldLayers[i], y = 1254 + i * 40;
    const cell = (layer, rotor, numberX, idsX, roleX, rangeX) =>
      `<g data-part-ids="${layer.ids.join(' ')}" data-layer-z-mm="${layer.range.join(' ')}">
<text x="${numberX}" y="${y + 25}" text-anchor="middle" font-size="17">${i + 1}</text>
<text x="${idsX}" y="${y + 25}" font-size="18" font-weight="bold" fill="${rotor === 'blue' ? '#145d99' : '#997019'}">${esc(layer.label)}</text>
<text x="${roleX}" y="${y + 25}" font-size="16">${esc(layer.caption)}</text>
<text x="${rangeX}" y="${y + 25}" text-anchor="end" font-size="16">${layer.range.map(fmt).join('-')} mm</text>
</g>`;
    return `<rect x="40" y="${y}" width="1120" height="40" fill="${i % 2 ? '#f7f6f2' : 'white'}" stroke="#c8c0b3"/>
${cell(blue, 'blue', 65, 98, 295, 580)}${cell(gold, 'gold', 625, 658, 865, 1145)}`;
  }).join('\n');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="600mm" height="810mm" viewBox="0 0 1200 1620" role="img" aria-labelledby="side-title side-desc">
<title id="side-title">IR4 labelled handle mount, three metal sleeves and front locking nut</title>
<desc id="side-desc">Uniform scales: overall swept envelope 1:2, cropped central section and handle cross-section 3:1. All 26 plywood IDs are identified. S1 rear is ${fmt(m.sleevesMm.rear)} mm, S2 middle is ${fmt(m.sleevesMm.betweenRotors)} mm, S3 front is ${fmt(m.sleevesMm.front)} mm for ${t} mm plywood. Three fixed washers and a steel M8 locking nut are labelled. The 100 mm bolt and 78 mm smooth shank require actual fit checks. The TPU cap section matches its supplied CAD and STL; retention remains untested. Handle length is ${fmt(HANDLE_LENGTH)} mm; only fragments and a cross-section are shown, not a compressed full handle. Bearing and thread interiors are schematic. Reference, NOT a cut file.</desc>
<defs>
<clipPath id="core-window"><rect x="390" y="175" width="680" height="270"/></clipPath>
</defs>
<rect width="1200" height="1620" fill="#f7f6f2"/>
<g font-family="Arial,sans-serif" fill="#292721">
<text x="600" y="34" text-anchor="middle" font-size="25" font-weight="bold">IR4 - HANDLE MOUNT AND IDENTIFIED FIXED HARDWARE</text>
<text x="600" y="59" text-anchor="middle" font-size="17">Stock ${t} mm | equal horizontal and vertical scales | reference drawings, NOT laser toolpaths</text>
<text x="30" y="96" font-size="20" font-weight="bold">A. OVERALL SIDE VIEW - 1:2</text>
<text x="390" y="96" font-size="20" font-weight="bold">B. CENTRE SECTION - 3:1</text>
<g data-view-scale="1" transform="translate(145 385) scale(1)" id="overall-side-view">${assembly(false)}</g>
<path d="M75,${fmt(385 - radius)} H147 M75,${fmt(385 + radius)} H147 M85,${fmt(385 - radius)} V${fmt(385 + radius)}" fill="none" stroke="#544b40" stroke-width="1"/>
<text x="66" y="385" text-anchor="middle" font-size="17" transform="rotate(-90 66 385)">${fmt(2 * radius)} mm swept diameter</text>
<text x="105" y="135" font-size="17" fill="#145d99">Blue</text>
<path d="M141,139 L${fmt(145 + 2.5 * t)},150" stroke="#145d99"/>
<text x="232" y="174" font-size="17" fill="#997019">Gold</text>
<path d="M228,178 L${fmt(145 + m.goldStartZMm + 2.5 * t)},186" stroke="#997019"/>
<rect x="${fmt(145 + mount.headRangeZMm[0] - 2)}" y="363" width="${fmt(coverFront - mount.headRangeZMm[0] + 4)}" height="44" fill="none" stroke="#d08b20" stroke-width="1.5" stroke-dasharray="4 3"/>
<text x="227" y="379" font-size="17" fill="#9a6515">See B</text>
<text x="30" y="687" font-size="16">The thin side profile is intentional:</text>
<text x="30" y="709" font-size="16">550 mm star, ${t} mm plywood layers.</text>
<path d="M80,719 H180 M80,714 V724 M180,714 V724" stroke="#544b40"/>
<text x="130" y="738" text-anchor="middle" font-size="15">100 mm scale bar</text>
<text x="400" y="145" font-size="16" font-weight="bold">REAR</text>
<text x="1015" y="145" font-size="16" font-weight="bold">FRONT</text>
<text x="${fmt(detailX(2.5 * t))}" y="125" text-anchor="middle" font-size="18" fill="#145d99">BLUE: 1-5</text>
<text x="${fmt(detailX(m.goldStartZMm + 2.5 * t))}" y="125" text-anchor="middle" font-size="18" fill="#997019">GOLD: 1-5</text>
<g clip-path="url(#core-window)">
<g data-view-scale="6" transform="translate(650 ${detailY}) scale(6)" id="core-section">${assembly(true)}</g>
</g>
<rect x="390" y="175" width="680" height="270" fill="none" stroke="#d08b20" stroke-width="1.5"/>
${tags.join('\n')}
<text x="${fmt(detailX(2.5 * t))}" y="266" text-anchor="middle" font-size="14" font-weight="bold">BB1</text>
<text x="${fmt(detailX(m.goldStartZMm + 2.5 * t))}" y="266" text-anchor="middle" font-size="14" font-weight="bold">GB1</text>
<text x="${fmt(detailX((mount.headRangeZMm[0] + mount.headRangeZMm[1]) / 2))}" y="315" text-anchor="middle" font-size="14" font-weight="bold" fill="white">BH</text>
<text x="${fmt(detailX((mount.nutRangeZMm[0] + mount.nutRangeZMm[1]) / 2))}" y="283" text-anchor="middle" font-size="12" font-weight="bold">N1</text>
<text x="${fmt(detailX((m.blueBearingFacesZMm[1] + m.goldBearingFacesZMm[0]) / 2))}" y="316" text-anchor="middle" font-size="14" font-weight="bold" fill="white">AXLE 8 mm</text>
<text x="1080" y="375" font-size="17" font-weight="bold" fill="#145d99">CAP1</text>
<path d="M1075,370 H${fmt(detailX(coverFront - 3))}" stroke="#145d99"/>
${dimension(m.stationaryWasherFacesZMm[0], m.blueBearingFacesZMm[0], 468, `S1 rear: ${fmt(m.sleevesMm.rear)} mm`, '#23776b')}
${dimension(m.blueBearingFacesZMm[1], m.goldBearingFacesZMm[0], 522, `S2 middle: ${fmt(m.sleevesMm.betweenRotors)} mm`, '#bb3c31')}
${dimension(m.goldBearingFacesZMm[1], m.stationaryWasherFacesZMm[1], 468, `S3 front: ${fmt(m.sleevesMm.front)} mm`, '#76519a')}
${washerTags}
<path d="M650,616 H710 M650,611 V621 M710,611 V621" stroke="#544b40"/>
<text x="680" y="641" text-anchor="middle" font-size="15">10 mm scale bar</text>
<text x="390" y="679" font-size="19" font-weight="bold">ALL THREE SLEEVES ARE STATIONARY METAL, NOT PLYWOOD.</text>
<text x="390" y="713" font-size="17" font-weight="bold" fill="#23776b">S1: rear sleeve</text>
<text x="665" y="713" font-size="17" font-weight="bold" fill="#bb3c31">S2: middle sleeve</text>
<text x="940" y="713" font-size="17" font-weight="bold" fill="#76519a">S3: front sleeve</text>
<text x="390" y="737" font-size="16">W2 to BB1 INNER race</text>
<text x="665" y="737" font-size="16">BB1 to GB1 INNER races</text>
<text x="940" y="737" font-size="16">GB1 INNER race to W3</text>
<text x="390" y="773" font-size="16">BB1: blue bearing</text>
<text x="665" y="773" font-size="16">GB1: gold bearing</text>
<text x="940" y="773" font-size="16">N1: steel M8 locking nut</text>
<text x="390" y="803" font-size="16">W1: bolt-head washer</text>
<text x="665" y="803" font-size="16">W2: rear fixed washer</text>
<text x="940" y="803" font-size="16">W3: front fixed washer</text>
<text x="390" y="835" font-size="16">All 3 washers: ${WASHER_ID} mm ID x ${WASHER_OD} mm OD x ${WASHER_THICKNESS} mm thick. BH = bolt head.</text>
<text x="390" y="865" font-size="16" fill="#145d99">CAP1: stationary ${COVER_OD} mm TPU 95A cap. CAD and STL supplied; test fit first.</text>
<text x="390" y="895" font-size="16">The metal nut clamps the inner-race stack. The cover carries NO clamp load.</text>
<text x="390" y="925" font-size="16">${BOLT_LENGTH} mm bolt / ${NOMINAL_SMOOTH_SHANK} mm smooth shank shown NOMINALLY. Measure the actual bolt.</text>
<text x="390" y="955" font-size="16">Acceptable measured smooth length: ${mount.measuredSmoothShankAcceptanceMm.map(fmt).join('-')} mm; also check journal fit.</text>
<text x="390" y="985" font-size="16">Thread/runout must stay clear of both bearings. Supplier tolerance alone does NOT prove fit.</text>
<text x="390" y="1015" font-size="16">Bare rotor gap: 12 mm. H1-to-GH gap: ${fmt(m.starFaceGapMm)} mm. Rotating envelopes: 5 mm clear.</text>
<text x="390" y="1045" font-size="16">Full round handle is ${fmt(mount.minimumHandleEnvelopeClearanceMm)} mm behind the rear rotating envelope, nominally.</text>
<text x="390" y="1075" font-size="16">S1 is 5 mm longer than IR3 to clear the unflattened handle. Do not use the old rear sleeve.</text>
<text x="390" y="1105" font-size="16">Handle fragments are cropped; the ${fmt(HANDLE_LENGTH)} mm length and lower taper are NOT compressed.</text>
<text x="390" y="1135" font-size="16">M3 bolts lie outside this central slice. Bearing interiors and thread profiles are schematic.</text>
<text x="390" y="1165" font-size="16">All geometry scales equally in X and Y. B and D are enlarged 6 times relative to A.</text>
<text x="390" y="1187" font-size="15">Sleeve colors identify parts, not paint. CAP1 is a non-structural, untested TPU prototype.</text>
<text x="30" y="789" font-size="19" font-weight="bold">D. HANDLE SECTION - 3:1</text>
<g data-view-scale="6" transform="translate(175 900) scale(6)" id="handle-section">
<path data-mount-id="handle-flat-section" data-seat-width-mm="${fmt(mount.seatToSeatMm)}" d="${dPath(handleSection)} ${dPath([[-flatHalf, -4.25], [flatHalf, -4.25], [flatHalf, 4.25], [-flatHalf, 4.25]])}" fill="#d8b98a" fill-rule="evenodd" stroke="#866b46" stroke-width=".12"/>
<path d="M${fmt(-flatHalf - 4)},-4 H${fmt(flatHalf + 4)} V4 H${fmt(-flatHalf - 4)} Z" fill="#454b50"/>
</g>
<text x="30" y="1029" font-size="16">Pole nominal OD: ${fmt(HANDLE_DIAMETER)} mm</text>
<text x="30" y="1059" font-size="16">Flats: ${FLAT_DEPTH} mm deep on EACH side</text>
<text x="30" y="1089" font-size="16">Seat to seat: ${fmt(mount.seatToSeatMm)} mm</text>
<text x="30" y="1119" font-size="16">Flat width: ${fmt(mount.flatWidthMm)} mm</text>
<text x="30" y="1149" font-size="16">Cross-hole: 8.5 mm; flats ${FLAT_LENGTH} mm long</text>
<text x="30" y="1179" font-size="16">Hole ${HANDLE_HOLE_FROM_END} mm from UNTAPERED end</text>
<path d="M40,1195 H1160" stroke="#c8c0b3"/>
<text x="40" y="1220" font-size="22" font-weight="bold">C. PLYWOOD ORDER - REAR TO FRONT (numbers match B)</text>
<text x="98" y="1245" font-size="18" fill="#145d99">Blue: 13 pieces</text>
<text x="658" y="1245" font-size="18" fill="#997019">Gold: 13 pieces</text>
${tableRows}
<path d="M600,1254 V1454" stroke="#c8c0b3"/>
<text x="600" y="1485" text-anchor="middle" font-size="17">Each numbered layer is ${t} mm thick. Rays and infill share ONE plane; they are not stacked.</text>
<text x="600" y="1515" text-anchor="middle" font-size="16">Rear to front: BH - W1 - HANDLE - W2 - S1 - BB1 - S2 - GB1 - S3 - W3 - N1. CAP1 covers the front.</text>
<text x="600" y="1545" text-anchor="middle" font-size="16">Brown = 4 outer-race shim packs, ${fmt(m.outerRaceShimPerFaceMm)} mm per face. Sleeves touch INNER races only.</text>
<text x="600" y="1575" text-anchor="middle" font-size="16">Nominal design only: verify handle seats, axle fit, nut engagement, cover fit and mounting strength before fabrication.</text>
<text x="600" y="1605" text-anchor="middle" font-size="15">Print standalone SVG at 100% for labelled scales. Browser resizing preserves proportions, not physical print size.</text>
</g></svg>`;
}

function bearingFitIllustrations(m) {
  const t = THICKNESS, bearingOd = 21.94, retainerId = 18;
  const plate = (id, a, b, od, bore, color) => {
    const outer = dPath([[a, -od / 2], [b, -od / 2], [b, od / 2], [a, od / 2]]);
    const inner = bore ? dPath([[a, -bore / 2], [b, -bore / 2], [b, bore / 2], [a, bore / 2]]) : '';
    return `<g data-fit-id="${id}" data-fit-range-mm="${fmt(a)} ${fmt(b)}" data-fit-od-mm="${od}" data-fit-bore-mm="${bore}">
<path d="${outer} ${inner}" fill="${color}" fill-rule="evenodd" stroke="#554c42" stroke-width=".06"/></g>`;
  };
  const core = (ids, start, color) => ids.map((id, i) => {
    const item = production.find(item => item.name === id);
    assert(item && item.part.outer.type === 'circle', `Missing circular core part: ${id}`);
    return plate(id, start + i * t, start + (i + 1) * t,
      item.part.outer.r * 2, item.part.holes[0].r * 2, color);
  }).join('');
  const line = (points, color = '#554c42') =>
    `<path d="${dPath(points, false)}" fill="none" stroke="${color}" stroke-width="1.2"/>`;
  const dimension = (a, b, y, label, color = '#554c42') => `${line([[a, y - 6], [a, y + 6]], color)}
${line([[b, y - 6], [b, y + 6]], color)}${line([[a, y], [b, y]], color)}
<text x="${fmt((a + b) / 2)}" y="${y + 25}" text-anchor="middle" font-size="18" fill="${color}">${esc(label)}</text>`;
  const page = (step, name, title, description, content) => ({
    step, name, title, description,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="260mm" height="150mm" viewBox="0 0 1040 600" role="img" aria-labelledby="fit-title fit-desc">
<title id="fit-title">${esc(title)}</title><desc id="fit-desc">${esc(description)}</desc>
<defs><clipPath id="blue-core-clip"><rect x="120" y="110" width="330" height="325"/></clipPath>
<clipPath id="gold-core-clip"><rect x="650" y="110" width="330" height="325"/></clipPath>
<clipPath id="bearing-pocket-clip"><rect x="330" y="90" width="265" height="320"/></clipPath>
<clipPath id="sleeve-stack-clip"><rect x="70" y="100" width="560" height="285"/></clipPath></defs>
<rect width="1040" height="600" fill="#f7f6f2"/>
<g font-family="Arial,sans-serif" fill="#292721">
<text x="30" y="35" font-size="25" font-weight="bold">${esc(title)}</text>
${content}
<text x="30" y="583" font-size="15">Reference illustration only. Uniform scales; wood sections are cropped, not compressed. Verify actual fit before assembly.</text>
</g></svg>`,
  });
  const blueX = 210, goldX = 740, coreY = 270, scale = 12;
  const first = page(1, 'bearing-fit-01-core-alignment.svg', '1. ALIGN THE THREE BEARING-SEAT LAYERS',
    `Blue H2/C1/H1 and gold GH/C2/F have matching ${BORE} mm nominal bores. Three ${t} mm plywood planes form a ${fmt(3 * t)} mm core. Central sections at 3:1.`, `
<text x="280" y="73" text-anchor="middle" font-size="19" font-weight="bold" fill="#145d99">BLUE CORE</text>
<text x="810" y="73" text-anchor="middle" font-size="19" font-weight="bold" fill="#997019">GOLD CORE</text>
${[['H2', 'C1', 'H1'], ['GH', 'C2', 'F']].map((ids, j) => ids.map((id, i) => {
    const x = [blueX, goldX][j] + scale * (i + .5) * t;
    return `<text x="${fmt(x)}" y="102" text-anchor="middle" font-size="17" font-weight="bold">${id}</text>`;
  }).join('')).join('')}
<g clip-path="url(#blue-core-clip)"><g data-fit-scale="12" transform="translate(${blueX} ${coreY}) scale(12)">${core(['H2', 'C1', 'H1'], 0, '#145d99')}</g></g>
<g clip-path="url(#gold-core-clip)"><g data-fit-scale="12" transform="translate(${goldX} ${coreY}) scale(12)">${core(['GH', 'C2', 'F'], 0, '#dfb03e')}</g></g>
<path d="M150,270 H410 M680,270 H940" stroke="#69747d" stroke-dasharray="5 4"/>
<text x="140" y="260" font-size="16">REAR</text><text x="365" y="260" font-size="16">FRONT</text>
<text x="670" y="260" font-size="16">REAR</text><text x="895" y="260" font-size="16">FRONT</text>
${dimension(blueX, blueX + scale * 3 * t, 459, `3t = ${fmt(3 * t)} mm`)}
${dimension(goldX, goldX + scale * 3 * t, 459, `3t = ${fmt(3 * t)} mm`)}
<text x="30" y="519" font-size="18">All six bores: ${fmt(BORE)} mm nominal. Verify a close SLIDING bearing fit, not a forced fit.</text>
<text x="30" y="549" font-size="17">Use M3 alignment holes and a straight removable bore mandrel. Rays share the infill plane. Sections: 3:1.</text>`);
  const bearingStart = m.blueBearingFacesZMm[0], bearingEnd = m.blueBearingFacesZMm[1];
  const sectionX = 360, sectionY = 250;
  const rearShimX = sectionX + scale * (t + bearingStart) / 2;
  const frontShimX = sectionX + scale * (bearingEnd + 4 * t) / 2;
  const second = page(2, 'bearing-fit-02-bearing-and-shims.svg', '2. CENTRE ONE BEARING WITH EQUAL OUTER-RACE SHIMS',
    `Assembled blue centre at 3:1; gold equivalent IDs are also identified. Bearing width ${BEARING_WIDTH} mm and two ${fmt(m.outerRaceShimPerFaceMm)} mm outer-race shim packs fill the ${fmt(3 * t)} mm core pocket.`, `
${['BT1', 'H2', 'C1', 'H1', 'BT2'].map((id, i) =>
    `<text x="${fmt(sectionX + scale * (i + .5) * t)}" y="76" text-anchor="middle" font-size="17" font-weight="bold">${id}</text>`).join('')}
<g clip-path="url(#bearing-pocket-clip)"><g data-fit-scale="12" transform="translate(${sectionX} ${sectionY}) scale(12)">
${plate('BT1', 0, t, 90, retainerId, '#145d99')}
${core(['H2', 'C1', 'H1'], t, '#145d99')}
${plate('BT2', 4 * t, 5 * t, 90, retainerId, '#145d99')}
${plate('rear-outer-shim', t, bearingStart, SHIM.outsideDiameterMm, SHIM.insideDiameterMm, '#ae6a36')}
${plate('front-outer-shim', bearingEnd, 4 * t, SHIM.outsideDiameterMm, SHIM.insideDiameterMm, '#ae6a36')}
${plate('BB1', bearingStart, bearingEnd, bearingOd, 8, '#8898a7')}
</g></g>
<text x="30" y="152" font-size="18" font-weight="bold" fill="#ae6a36">REAR shim: ${fmt(m.outerRaceShimPerFaceMm)} mm</text>
${line([[30, 166], [320, 166], [rearShimX, 128]], '#ae6a36')}
<text x="670" y="152" font-size="18" font-weight="bold" fill="#ae6a36">FRONT shim: ${fmt(m.outerRaceShimPerFaceMm)} mm</text>
${line([[670, 166], [610, 166], [frontShimX, 128]], '#ae6a36')}
<text x="670" y="240" font-size="18" font-weight="bold">BB1 (blue) / GB1 (gold)</text>
<text x="670" y="270" font-size="17">${BEARING_WIDTH} mm wide x ${bearingOd} mm OD</text>
<text x="670" y="300" font-size="17">Grey = measured bearing envelope.</text>
<text x="670" y="330" font-size="17">Internal race / seal widths omitted.</text>
<text x="30" y="250" font-size="17">Rear retainer</text>
<text x="30" y="279" font-size="17">BT1 / GT1 stays removable.</text>
${line([[30, 294], [315, 294], [sectionX + scale * t / 2, 364]])}
${dimension(sectionX + scale * t, sectionX + scale * 4 * t, 444, `${fmt(3 * t)} mm pocket = shim + ${BEARING_WIDTH} + shim`)}
<text x="30" y="512" font-size="17">Fit from OPEN REAR: front shim first, then bearing, then rear shim. Bolt on BT1 / GT1 LAST.</text>
<text x="30" y="543" font-size="17">Brown PETG rings: ${SHIM.outsideDiameterMm} mm OD / ${SHIM.insideDiameterMm} mm ID. Gold: GT1-GH-C2-F-M. Scale 3:1.</text>`);
  const overlap = (bearingOd - retainerId) / 2;
  const third = page(3, 'bearing-fit-03-contact-zones.svg', '3. CHECK RETAINER OVERLAP AND SLEEVE CLEARANCE',
    `Front-face overlay at 3:1: measured bearing OD ${bearingOd} mm, measured outer-race boundary ${SHIM.outerRaceBoundaryDiameterMm} mm, PETG shim ${SHIM.outsideDiameterMm} mm OD/${SHIM.insideDiameterMm} mm ID, 18 mm retainer opening and maximum 12 mm metal sleeve. Other bearing internal dimensions remain unmodelled.`, `
<text x="30" y="73" font-size="17">Front-face overlay, NOT an internal bearing/race drawing. Scale 3:1.</text>
<g data-fit-scale="12" transform="translate(285 260) scale(12)">
<circle r="${bearingOd / 2}" fill="#d1d8de" stroke="#554c42" stroke-width=".08" data-fit-circle="bearing-od" data-diameter-mm="${bearingOd}"/>
<path d="${compound(circle(0, 0, SHIM.outsideDiameterMm / 2))} ${compound(circle(0, 0, SHIM.insideDiameterMm / 2))}" fill="#ae6a36" fill-rule="evenodd"/>
<circle r="${SHIM.outerRaceBoundaryDiameterMm / 2}" fill="none" stroke="#bb3c31" stroke-width=".06" stroke-dasharray=".3 .15" data-fit-circle="outer-race-boundary" data-diameter-mm="${SHIM.outerRaceBoundaryDiameterMm}"/>
<circle r="9" fill="none" stroke="#145d99" stroke-width=".12" stroke-dasharray=".4 .2" data-fit-circle="retainer-opening" data-diameter-mm="18"/>
<circle r="6" fill="none" stroke="#23776b" stroke-width=".12" stroke-dasharray=".4 .2" data-fit-circle="max-sleeve-od" data-diameter-mm="12"/>
<circle r="4" fill="#f7f6f2" stroke="#554c42" stroke-width=".08" data-fit-circle="bearing-id" data-diameter-mm="8"/>
</g>
<text x="510" y="142" font-size="18" font-weight="bold" fill="#ae6a36">Brown: PETG ring ${SHIM.outsideDiameterMm} OD / ${SHIM.insideDiameterMm} ID</text>
<text x="510" y="172" font-size="17">Red boundary ${SHIM.outerRaceBoundaryDiameterMm} mm; ${SHIM.radialShieldClearanceMm} mm radial hole margin.</text>
${line([[500, 154], [450, 154], [395, 194]], '#ae6a36')}
<text x="510" y="231" font-size="18" font-weight="bold" fill="#145d99">Blue dashed circle: 18 mm retainer opening</text>
${line([[500, 242], [420, 242], [393, 260]], '#145d99')}
<text x="510" y="293" font-size="18" font-weight="bold" fill="#23776b">Green dashed circle: 12 mm MAXIMUM sleeve OD</text>
<text x="510" y="323" font-size="17">Must also fit the ACTUAL inner-race contact land.</text>
${line([[500, 307], [420, 307], [357, 260]], '#23776b')}
<text x="510" y="382" font-size="18">White centre: measured 8 mm bearing bore</text>
${line([[500, 394], [445, 394], [285, 293]])}
<text x="30" y="451" font-size="18">18 mm opening - 12 mm sleeve = 3 mm radial clearance. Sleeve bore 8.1-8.3 mm is provisional.</text>
<text x="30" y="493" font-size="18" font-weight="bold">Shims touch OUTER-race rims. Metal sleeves touch INNER races only. Retainer overlap: ${fmt(overlap)} mm.</text>
<text x="30" y="531" font-size="17">Rim boundary is user-measured. Other race/land widths remain unknown. Inspect all four actual bearing faces.</text>`);
  const sleeveParts = [
    ['W2', -12.6, -11, 16, 8.4, '#69747d'],
    ['S1', -11, m.blueBearingFacesZMm[0], 12, 8.2, '#23776b'],
    ['BB1', ...m.blueBearingFacesZMm, bearingOd, 8, '#8898a7'],
    ['S2', m.blueBearingFacesZMm[1], m.goldBearingFacesZMm[0], 12, 8.2, '#bb3c31'],
    ['GB1', ...m.goldBearingFacesZMm, bearingOd, 8, '#8898a7'],
    ['S3', m.goldBearingFacesZMm[1], m.stationaryWasherFacesZMm[1], 12, 8.2, '#76519a'],
    ['W3', m.stationaryWasherFacesZMm[1], m.stationaryWasherFacesZMm[1] + 1.6, 16, 8.4, '#69747d'],
  ];
  const stackX = z => 185 + z * 8;
  const fourth = page(4, 'bearing-fit-04-stationary-sleeves.svg', '4. THREE METAL SLEEVES - INNER-RACE CONTACT ONLY',
    `Assembled centre at 2:1 with fixed washers W2 and W3. S1 ${fmt(m.sleevesMm.rear)} mm, S2 ${fmt(m.sleevesMm.betweenRotors)} mm, S3 ${fmt(m.sleevesMm.front)} mm. Grey wood context is cropped; bearing interior details omitted.`, `
<text x="30" y="73" font-size="17">Assembled sleeve/inner-race clamp path. Rear is LEFT; front is RIGHT. Scale 2:1.</text>
<g clip-path="url(#sleeve-stack-clip)"><g data-fit-scale="8" transform="translate(185 240) scale(8)">
<g opacity=".25">
${plate('BT1', 0, t, 90, retainerId, '#145d99')}${core(['H2', 'C1', 'H1'], t, '#145d99')}${plate('BT2', 4 * t, 5 * t, 90, retainerId, '#145d99')}
${plate('GT1', m.goldStartZMm, m.goldStartZMm + t, 90, retainerId, '#dfb03e')}
${core(['GH', 'C2', 'F'], m.goldStartZMm + t, '#dfb03e')}
${plate('M', m.goldStartZMm + 4 * t, m.goldStartZMm + 5 * t, 144, retainerId, '#dfb03e')}
</g>
${sleeveParts.map(args => plate(...args)).join('')}
${plate('fixed-8mm-axle', -14, m.stationaryWasherFacesZMm[1] + 3, 8, 0, '#454b50')}
</g></g>
<text x="${fmt(stackX(2.5 * t))}" y="194" text-anchor="middle" font-size="14" font-weight="bold">BB1</text>
<text x="${fmt(stackX(m.goldStartZMm + 2.5 * t))}" y="194" text-anchor="middle" font-size="14" font-weight="bold">GB1</text>
<text x="82" y="123" font-size="17" font-weight="bold">W2</text>${line([[96, 130], [stackX(-11.8), 174]])}
<text x="${fmt(stackX(m.stationaryWasherFacesZMm[1] + .8))}" y="123" text-anchor="middle" font-size="17" font-weight="bold">W3</text>
${line([[stackX(m.stationaryWasherFacesZMm[1] + .8), 130], [stackX(m.stationaryWasherFacesZMm[1] + .8), 174]])}
${dimension(stackX(-11), stackX(m.blueBearingFacesZMm[0]), 410, `S1 rear: ${fmt(m.sleevesMm.rear)} mm`, '#23776b')}
${dimension(stackX(m.blueBearingFacesZMm[1]), stackX(m.goldBearingFacesZMm[0]), 457, `S2 middle: ${fmt(m.sleevesMm.betweenRotors)} mm`, '#bb3c31')}
${dimension(stackX(m.goldBearingFacesZMm[1]), stackX(m.stationaryWasherFacesZMm[1]), 410, `S3 front: ${fmt(m.sleevesMm.front)} mm`, '#76519a')}
<text x="665" y="153" font-size="18" font-weight="bold">Sleeves do NOT rotate.</text>
<text x="665" y="188" font-size="17">Ends must touch INNER-race lands.</text>
<text x="665" y="223" font-size="17">No contact with plywood or seals.</text>
<text x="665" y="273" font-size="17">Shown OD: 12 mm MAXIMUM.</text>
<text x="665" y="308" font-size="17">Shown bore: 8.2 mm nominal.</text>
<text x="665" y="343" font-size="17">Measure race land and shaft fit.</text>
<text x="665" y="398" font-size="17">Grey bearing blocks show envelopes,</text>
<text x="665" y="428" font-size="17">not internal race dimensions.</text>
<text x="30" y="524" font-size="17">Clamp path: W2 - S1 - BB1 INNER race - S2 - GB1 INNER race - S3 - W3.</text>
<text x="30" y="552" font-size="17">Metal carries axle clamp load. Rotating wood and outer races remain separate; never overtighten to hide play.</text>`);
  return [first, second, third, fourth];
}

function instructionsHtml(report, centre) {
  const m = report.mechanism;
  const mount = report.handleMount;
  const m3 = mechanism(3), mEighth = mechanism(3.175);
  const currentSheetCount = sheets.length + 1;
  const currentPartCount = report.productionParts + 4 + centre.accentCentresMm.length;
  const currentSheets = sheets.map(sheet => ({
    name: sheet.name,
    description: sheet.name.startsWith('sheet-04-') ? 'H2 and C2 only. The original engraved M is omitted.' : sheet.description,
  }));
  currentSheets.push({ name: 'sheet-07-bethlehem-centre.svg', description: 'Revised M, carrier C, fixed D1-D3 and eight MS star accents.' });
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rotor mechanism and current Bethlehem-star front finish</title>
<style>
body{margin:0;background:#f3efe7;color:#23303b;font:16px/1.6 system-ui,sans-serif}
main{max-width:1060px;margin:auto;padding:28px}h1{line-height:1.15;font-size:34px}
h2{margin-top:32px}a{color:#145d99}.hero{display:block;width:auto;max-width:100%;height:auto;max-height:min(1000px,85vh);margin:auto}
.side{width:100%;height:auto}.controls{display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:14px;background:white}
.controls label{display:block}.controls input{width:100%}
.notice{border-left:5px solid #c18b1b;background:#fff5da;padding:15px 20px}
.good{background:#e8f0e8;padding:12px 18px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:18px}
.card{background:white;padding:16px;border-radius:8px}.card svg{width:100%;height:auto}
.fit-figure{margin:18px 0 24px}.fit-figure img{display:block;width:100%;height:auto}.fit-figure figcaption{font-size:14px}
table{border-collapse:collapse;width:100%;background:#fff}td,th{border:1px solid #c8c0b3;padding:9px;text-align:left}
code{background:#e9e3da;padding:2px 5px}li{margin:7px 0}.red{color:#d00000}.blue{color:#0000c0}
@media print{body{background:white}main{padding:0}.card{break-inside:avoid}a{color:inherit}}
</style></head><body><main>
<div class="notice"><b>CURRENT DESIGN: Bethlehem-star centre and flipped bolt.</b>
The bolt head is at the front inside the fixed star relief; the locking nut is at the rear behind the handle.
There is no front nut or printed cover. Use <a href="../laser-current/manifest.json">the current seven-sheet manifest</a>
or <a href="../START-HERE.html">the project start page</a>. Historical drawings are linked only under the closed legacy section below.</div>
<h1>Ukrainian Christmas star<br>550 mm / ${currentSheetCount} sheets / stationary Bethlehem centre</h1>
<div class="notice"><b>Two independent rotors behind a stationary layered centre.</b>
The cross-bolt handle mount retains three stationary metal sleeves.
Blue and gold remain <b>two separate structural assemblies</b>, each with <b>one bearing centred in its three-layer star core</b>
and its own four M3 bolts. There are no separate rear bearing cartridges.
There is <b>no glue or through-bolt connecting the two stars</b>. Only the stationary axle and inner-race sleeves are shared.
This revision uses <b>two bearings total</b>. M is both the gold medallion and its front bearing retainer.</div>
<p>Original traditional-style design, inspired by the supplied reference photos rather than tracing their floral pattern or printed artwork.
Two eight-ray stars, botanical openings, baby-blue window plates and a fixed gold/baby-blue/gold Bethlehem relief.
The deep-blue M has its circular border and eight glued stars, not the old engraved star or crosses.
Blue and gold paint colours are separate from laser-operation colours.</p>
<h2>Complete assembly, including the full handle</h2>
<img class="hero" data-current-overview src="../christmas-star-colour-scheme/assembly-overview.svg" alt="Complete front assembly: 550 mm star and full-length 1447.8 mm deep-blue handle, with the axle 40 mm below the mounting end">
<p><a href="../christmas-star-colour-scheme/assembly-overview.svg">Open the complete front assembly</a>.
The full nominal ${fmt(mount.handleLengthMm)} mm handle is shown without a break or shortened length.
Its top is hidden behind the star; the axle is ${fmt(mount.holeFromUntaperedEndMm)} mm below that end.
The handle does not rotate. The enlarged front detail below is deliberately separate from this complete view.</p>
<h2>Star-face detail</h2>
<img class="side" data-current-front src="../christmas-star-colour-scheme/assembly-front.svg" alt="Enlarged star face only: three-tier stationary Bethlehem centre, eight accents on rotating M and 3 mm gold borders on blue faces">
<p><a href="../christmas-star-colour-scheme/START-HERE.html">Open the current interactive view to turn each rotor independently</a>.
The initial ray offset is 22.5 degrees, not a fixed connection. M and its small stars turn with gold; the large relief stays fixed.</p>
<p><b>Reference scales:</b> the standalone front overview and star-face SVGs are 1:1.
The side drawing includes an unbroken full-length handle and two full-diameter rotor envelopes,
plus separately enlarged axle and centre details. Every geometric view preserves the same scale
in both axes; only the labelled clamp-path boxes are schematic. Browser images resize these references.
Use cutting SVGs, not an illustration, for machine dimensions.</p>
<div class="notice"><b>Digital fabrication template, not a physically tested prototype.</b>
Geometry and SVG rendering are checked; actual plywood, kerf, bearings, glue joints and axle assembly must be trial-fitted.
The single-bearing cores are for a lightweight, hand-turned decorative star, not a motorized or high-speed rotor.
<b>A single bearing's resistance to tilt has not been established for your actual hardware and finished star.</b>
Trial-build a representative core and test its mounting under the intended load before cutting the full set.
If it tilts, wobbles or rubs, stop and review the bearing/support arrangement; do not force a tighter fit to hide play.
Do not add a motor, heavy ornaments or lights without separately reviewing the mounting and balance.</div>
<h2>Files and material</h2>
<ul>
<li><b>Wooden size:</b> 550 x 550 mm in the initial display. During rotation, tip corners sweep a circle of
${fmt(report.maximumSweptDiameterMm)} mm diameter. Allow room for that full sweep, plus any accessories.</li>
<li><b>Stock:</b> ${currentSheetCount} nominal 12 x 20 inch (304.8 x 508 mm) birch sheets. Every current cutting SVG is 498 x 304.8 mm,
matching the smaller usable width of the machine and plywood, with at least 5 mm geometry margin.
Check the physical sheet size and your clamps before cutting. Run with the 498 mm side along the machine's long axis.</li>
<li><b>Calculation thickness:</b> ${THICKNESS} mm. Material sold as 1/8 inch is nominally 3.175 mm; measure every central
lamination and use actual stack measurements. The tube lengths below depend on thickness. There are no thickness-dependent press-fit joints.</li>
<li><b>Parts:</b> ${currentPartCount} pieces: 26 structural rotor pieces, eight small accents glued to M,
and four stationary centre parts C/D1/D2/D3. M remains the gold front bearing retainer with an 18 mm round opening.
H2/C1/H1 form the blue bearing seat; GH/C2/F form the gold seat.</li>
<li><b>No cutting coupon is included.</b> Use the actual measured material and hardware and dry-fit without forcing any opening.</li>
<li><a href="../christmas-star-colour-scheme/assembly-front.svg">Current front preview</a> and <a href="current-assembly-side.svg">current flipped-bolt section</a>
are reference illustrations only. <b>Do not send either preview to the laser.</b></li>
</ul>
<h2>Laser settings and import</h2>
<ol>
<li>Import the production SVGs at <b>100%, millimeters, 1:1</b>. Verify a large backing disk measures <b>284 mm</b>,
the medallion measures <b>144 mm</b>, and each production document is <b>498 x 304.8 mm</b>. Do not use "fit to page."</li>
<li><b class="red">RED #ff0000:</b> through-cut centerlines (0.10 mm display stroke).
<b class="blue">BLUE #0000ff:</b> line engrave / score (0.15 mm display stroke).
Set blue to line mode, not fill/raster. Disable any other colors.</li>
<li>Run blue engraving first, interior red openings next, and red part outlines last. SVG grouping is not a substitute
for configuring the operation order in your laser software. No page rectangle or live text is present in the cut files.</li>
<li>No kerf compensation is baked in. Verify the actual laser kerf and hardware fit without forcing the parts.
Do not interpret the displayed stroke width as the physical kerf. Do not prescribe laser power or speed without testing your specific machine.</li>
<li>Keep the original scale. Globally scaling these files changes the bearing bores, screw holes and wood bridges.
Use ventilation, manufacturer-recommended material settings and active fire supervision.</li>
</ol>
<h2>${currentSheetCount} current production layouts</h2>
<p>Sheets <b>01 and 02</b> each supply <b>four B rays and two G rays</b>.
Sheet <b>03</b> supplies the <b>four remaining G rays</b>. Blue retainers BT1/BT2 are on sheet 01; gold rear retainer GT1 is on sheet 02.
Cut <b>each of the seven current files once</b>. Sheet 04 omits the original engraved M;
sheet 07 supplies revised M, C/D1-D3 and the eight small accents. Keep BT parts with blue and GT1/M with gold.
These thumbnails show the actual current cutting files, not the superseded source layouts.</p>
<div class="grid">${currentSheets.map((sheet, i) => `<section class="card"><h3><a href="../laser-current/${sheet.name}">Sheet ${String(i + 1).padStart(2, '0')}</a></h3>
<img class="side" data-current-sheet="${i + 1}" src="../laser-current/${sheet.name}" alt="Current cutting sheet ${i + 1}: ${esc(sheet.description)}"><p>${sheet.description}</p></section>`).join('')}</div>
<h2>One centred bearing per star and a stationary axle</h2>
<p>Use <b>two matching bearings</b>, each measured <b>8 mm ID x 21.94 mm OD x ${BEARING_WIDTH} mm width</b>:
<b>BB1</b> for blue and <b>GB1</b> for gold. Each outer race seats directly in the reinforced star core,
not in a cartridge behind it. Its axial midpoint coincides with the middle ray/infill plane; this is not a claim about the full star's centre of mass.
An M8-compatible axle with smooth 8 mm bearing journals is preferable to bearing directly on screw threads.
Secure the axle against rotation and axial movement through the approved wooden handle mount described below.
Each star carries its own bearing outer race; both inner races and the three metal sleeves stay stationary.</p>
<p><a href="current-assembly-side.svg">Open the complete current side assembly and enlarged axle details</a>.
The overall view includes the full handle, both complete rotor envelopes and the front relief.
The enlarged axle view shows all ten plywood layers, both bearings, four outer-race shims,
three metal sleeves, three washers and the reversed head/nut arrangement at their actual nominal axial positions.
The clamp-path row and front-centre section explain the stationary C/D1-D3 independently of rotating M.
B1-B8 and C1 occupy one shared plane; G1-G8 and C2 occupy another.</p>
<div class="good"><b>There are THREE stationary METAL sleeves, not plywood spacers.</b>
<ul><li><b>S1 REAR (green): ${fmt(m.sleevesMm.rear)} mm</b>, W2 rear washer to BB1's rear inner race.</li>
<li><b>S2 MIDDLE (red): ${fmt(m.sleevesMm.betweenRotors)} mm</b>, BB1's front inner race to GB1's rear inner race.</li>
<li><b>S3 FRONT (purple): ${fmt(m.sleevesMm.front)} mm</b>, GB1's front inner race to W3 front washer.</li></ul>
These lengths are calculated for ${THICKNESS} mm plywood; actual measurements govern.
The middle sleeve runs on the axle between BB1's front inner-race face and GB1's rear inner-race face.
It is highlighted red in the centre detail and is <b>${fmt(m.sleevesMm.betweenRotors)} mm long</b> for ${THICKNESS} mm stock.
Its ends touch the <b>inner races only</b>; it does not rotate with either star.
It passes inside the wood openings, so its length is not the 12 mm bare-part gap or the ${fmt(m.starFaceGapMm)} mm large-plate gap.
The drawing shows sleeves at their <b>12 mm maximum outside envelope</b> and a <b>nominal 8.2 mm bore</b>;
this is not a verified hardware fit. Actual shaft clearance and the bearing inner-race contact land govern.</div>
<img class="side" data-current-side src="current-assembly-side.svg" alt="Complete side assembly with full-length handle and both rotor envelopes; enlarged ten-layer axle stack, rear locking nut and front head inside the fixed Bethlehem star">
<table><thead><tr><th>Assembly</th><th>Back-to-front plywood order</th><th>Own fasteners</th></tr></thead><tbody>
<tr><td>Blue rotor, 13 pieces</td><td>BT1, H2, [B1-B8 and C1 in one plane], H1, BT2</td><td>Four M3 bolts through blue only</td></tr>
<tr><td>Gold rotor, 13 pieces</td><td>GT1, GH, [G1-G8 and C2 in one plane], F, M</td><td>Four M3 bolts through gold only</td></tr>
</tbody></table>
<p><b>Hardware not cut from plywood:</b> two bearings (<b>BB1</b> = blue; <b>GB1</b> = gold);
one fixed M8-compatible axle and its handle/locking hardware; three accurately sized metal inner-race sleeves
(<b>S1</b> = rear, <b>S2</b> = middle, <b>S3</b> = front); <b>four outer-race-only shim packs</b>, one on each bearing face;
<b>three M8 flat washers</b>, <b>one M8 nylon-insert locking nut</b>; <b>eight</b> M3 bolts with washers and locking nuts; wood glue.
Each rotor clamps <code>5t</code> of plywood, where <code>t</code> is measured thickness.
Choose or shorten fasteners to the projection limits below. No single off-the-shelf bolt length is guaranteed.</p>
<div class="notice"><b>Keep a 12 mm bare-part gap from BT2's front face to GT1's rear face.</b>
The facing large star plates H1 and GH are ${fmt(m.starFaceGapMm)} mm apart at ${THICKNESS} mm stock
(<code>12 + 2t</code>). There is no rear gold cartridge between them.
The middle metal sleeve establishes the separation. Never glue or bolt the stars together.</div>
<ul>
<li>Maximum front screw-head-plus-washer projection on <b>each</b> rotor: <b>3 mm</b>.</li>
<li>Maximum rear nut, washer and exposed-thread projection on <b>each</b> rotor: <b>4 mm total</b>.</li>
<li>The 12 mm bare-part gap therefore leaves <b>5 mm minimum between complete rotating hardware envelopes</b>,
at <b>every</b> relative angle. Nothing may protrude past these limits into the gap.</li>
<li>At ${THICKNESS} mm stock the wood/hub pack is ${fmt(m.goldBodyEndZMm)} mm long; including the permitted
end fasteners its envelope is ${fmt(m.goldEnvelopeZMm[1] - m.blueEnvelopeZMm[0])} mm long.
The fixed washer contact faces span ${fmt(m.stationaryWasherFaceSpanMm)} mm, before adding washer/nut thickness,
handle clamping thickness and thread engagement. Measure these to confirm the nominal axle selection below.</li>
</ul>
<h2>Handle mount with the reversed bolt</h2>
<p>Handle: <a href="https://www.homedepot.com/p/57-in-Tapered-Utility-Handle-with-1-13-in-Diameter-78755-947/331033737">57-inch tapered utility handle, model 78755-947</a>.
Listed nominal length is ${fmt(HANDLE_LENGTH)} mm and diameter ${fmt(HANDLE_DIAMETER)} mm.
<b>Use the full-width UNTAPERED end for the mount.</b> Measure the maximum actual diameter over the portion behind the swept star;
the drawing's cylindrical envelope is nominal, and the lower taper/end shape is not modelled.</p>
<ol>
<li>Mark the cross-hole centre <b>${HANDLE_HOLE_FROM_END} mm from the untapered end</b>.
Make two opposite, parallel washer seats, each <b>${FLAT_LENGTH} mm long and ${FLAT_DEPTH} mm deep</b> at the centre.
Drill the <b>8.5 mm cross-hole</b> perpendicular to the handle and both seats.
Use a clamped jig; keep the hole centred and avoid split, cracked or damaged wood.</li>
<li>The calculated seat-to-seat thickness is <b>${fmt(mount.seatToSeatMm)} mm</b>.
The flat width is <b>${fmt(mount.flatWidthMm)} mm</b>, supporting the 16 mm washer without bridging the curved wood.
Measure the finished seats; do not use the nominal round diameter as the mounting thickness.</li>
<li>The current rear-to-front handle sequence is <b>N1 rear locking nut - W1 washer - HANDLE - W2 washer - S1</b>.
W1 spreads the rear locking-nut contact on the rear flat; W2 seats on the front flat and contacts S1.
BH is now at the front inside the stationary Bethlehem centre, not behind the handle.
The whole unflattened handle is calculated to remain <b>${fmt(mount.minimumHandleEnvelopeClearanceMm)} mm</b> behind the rear rotating fastener envelope.
Check the real handle, paint, bending and hardware at all rotor angles; maintain at least 5 mm actual clearance.</li>
</ol>
<p><b>Recheck the actual reversed axle:</b> both bearings must sit on suitably fitting smooth journals,
and the rear locking nut must fully engage without bottoming on the shank or thread runout.
The old head-to-bearing and front-nut calculations below do not verify this reversed arrangement.
The current 7.7 mm carrier hole and 12.8 mm across-flats pockets also do not accept every generic M8 bolt.
Use <a href="../bethlehem-star-laser-kit/START-HERE.html">the current centre guide</a> and measured hardware; never force the fit.</p>
<details><summary>Legacy axle candidate and screening calculations - original front-nut arrangement only</summary>
<p><a href="independent-rotation-side-view.svg">Archived original side drawing</a> |
<a href="assembly-preview.svg">Archived engraved-M front drawing</a> |
<a href="CAP1/START-HERE.html">Superseded CAP1 cover CAD</a>.
These are not the current design and are not displayed in the main guide.</p>
<table><thead><tr><th>Fixed hardware</th><th>Selected nominal dimensions / source</th></tr></thead><tbody>
<tr><td>BH and axle: partial-thread M8 x 1.25 hex bolt</td><td><a href="https://belmetric.com/m8x1-25-hex-head-cap-screw-a2-70-stainless-din-931-933/">BelMetric: select Partial Thread, 100 mm</a>,
SKU BR8X100PSS. <a href="https://belmetric.com/content/A-PDF_Drawings/BR8X100PSS.pdf/">Supplier drawing</a>:
100 mm under head, 78 mm nominal smooth length, 22 +/- 3 mm threaded length, 13 mm head across flats, 5.3 mm head height.</td></tr>
<tr><td>W1, W2, W3: THREE fixed flat washers</td><td><a href="https://maedlernorthamerica.com/partshop/washer-din-en-iso-7089-din-125-a-for-m8-84x160x16mm-material-stainless-v2a-pn-65399158/">Maedler 65399158</a>,
8.4 mm ID x 16 mm OD x 1.6 mm thick.</td></tr>
<tr><td>N1: front steel nylon-insert locking nut</td><td><a href="https://belmetric.com/nylon-locking-nut-a2-stainless-din-985/">BelMetric NN8SS: select M8 x 1.25</a>.
<a href="https://belmetric.com/content/A-PDF_Drawings/NN8SS.pdf/">Supplier drawing</a>: 13 mm across flats, 8 mm total height.</td></tr>
</tbody></table>
<div class="notice"><b>The original 100 mm bolt is a NOMINAL legacy candidate, not a verified axle for the Bethlehem centre.</b>
A fully threaded bolt is not the chosen smooth-journal arrangement.
Both bearings must sit entirely on a suitably fitting smooth journal.
At the baseline model dimensions the last bearing ends ${fmt(mount.lastBearingDistanceFromHeadMm)} mm from the underside of the rear bolt head,
and the original front nut seats ${fmt(mount.nutSeatDistanceFromHeadMm)} mm from it.
Our screening interval for the measured smooth length is <b>${mount.measuredSmoothShankAcceptanceMm.map(fmt).join('-')} mm</b>;
also turn the actual nut to its intended clamping position and check that it does not bottom on the shank/runout.
The supplier's +/- 3 mm thread-length tolerance means <b>not every supplied bolt necessarily passes</b>.
Test journal diameter, bearing fit and tilt; if loose or incompatible, stop and select a properly fitting axle, not packing across the bearing seals.</div>
</details>
<h2 id="front-finish">Front finish: stationary Bethlehem-star laser SVG kit</h2>
<p><a href="../bethlehem-star-laser-kit/START-HERE.html"><b>Open the Bethlehem-star laser SVG kit and assembly instructions</b></a>.
The bolt is flipped: <b>BH bolt head at the front, N1 steel locking nut at the rear</b>.
There is no front locking nut or printed CAP1 cover in the current design.</p>
<p>From the front toward the handle, the fixed clamp path is
<b>BH head - C - W3 - S3 - GB1 inner race - S2 - BB1 inner race - S1 - W2 - HANDLE - W1 - N1 rear locking nut</b>.
Carrier C sits against W3 and supports the head. D1 and D2 provide the aligned hex pockets; solid D3 covers the head.
Dry-fit and check rear nut engagement, bearing journals and independent rotation before gluing D3 in place.</p>
<p><b>M still rotates with the gold-ray rotor</b>, retaining its round 18 mm opening and four M3 mounting holes.
C and D1/D2/D3 stay stationary. Do not glue or screw the fixed relief to M or either rotor.
The eight small gold stars are glued to M and rotate with it.
Cut only <a href="../laser-current/manifest.json">the current seven-sheet set</a>; its sheet 07 already contains these centre parts.</p>
<img class="side" src="../bethlehem-star-laser-kit/appearance-preview.svg" alt="Current Bethlehem centre: revised rotating M with eight glued stars behind the stationary C and D1-D3 relief">
<p><b>The carrier clamp load, plywood compression, head fit and relief stiffness remain physically unverified.</b>
The original front-nut/CAP1 drawings and calculated bolt projections are legacy references only, not validation of the flipped bolt.</p>
<p><b>This drilled wooden joint is not strength-rated or load-tested.</b>
Trial-build the mount and bearing cores under the intended decorative-star load before cutting all rays.
Check for splitting, pole flex, axle loosening and wobble. Do not treat the bolt grade or dimensional checks as a mounting load rating.</p>
<h2 id="bearing-fit">Bearing fit and the three stationary metal sleeves</h2>
<p>H2, C1, H1, GH, C2 and F have <b>${BORE.toFixed(2)} mm nominal</b> centre bores.
Verify a close sliding fit with the actual cut material; any bore adjustment must stay consistent across all <b>six</b> bores.
Do not force bearings into plywood. BT1, BT2, GT1 and M have <b>18 mm openings</b> to retain the outer-race rim.
M's larger centre opening is intentional; it now also retains the gold bearing.
All central M3 holes are 3.4 mm on a 50 x 50 mm square.</p>
<ol>
<li>Align the three bearing-sized bores in each structural core while gluing its two plates and central infill.
Use the M3 alignment holes and a suitable straight alignment mandrel without forcing the fit.
The bearing pocket is <code>3t</code> long, not five separate rings; the single bearing is <code>${BEARING_WIDTH} mm</code> wide.
<figure class="fit-figure"><img src="bearing-fit-01-core-alignment.svg" alt="Step 1: labelled blue H2-C1-H1 and gold GH-C2-F three-layer cores with aligned bearing bores and core-depth dimensions">
<figcaption><a href="bearing-fit-01-core-alignment.svg">Open illustration 1</a>. Cropped core sections, 3:1 in the standalone SVG. The dashed line is the common bore axis, not an extra part.</figcaption></figure></li>
<li>Centre the bearing in this pocket using <b>equal outer-race-only shims on BOTH faces</b>.
Each face needs <code>(3t - ${BEARING_WIDTH}) / 2</code> mm: currently ${fmt(m.outerRaceShimPerFaceMm)} mm per face.
Use four equal shim packs total. Front retainers are BT2 for blue and M for gold; rear retainers are BT1 and GT1.
<p><b>Printable PETG prototype:</b> <a href="SHIMS/START-HERE.html">shim CAD, printing and fit guide</a>,
<a href="SHIMS/ORS-shim.scad">editable OpenSCAD</a>, <a href="SHIMS/ORS-shim.stl">single-ring STL (print FOUR)</a>.
Each ring is ${SHIM.outsideDiameterMm} mm OD, ${SHIM.insideDiameterMm} mm ID and ${SHIM.thicknessMm.toFixed(3)} mm thick.
The hole clears your measured ${SHIM.outerRaceBoundaryDiameterMm} mm outer-race boundary by ${SHIM.radialShieldClearanceMm} mm radially.
This is a measured-dimension prototype, not a precision metal shim or a verified printed fit.
Measure both bearing faces, actual printed holes/thickness and glued pocket depth; check for shield contact and PETG creep.
S1/S2/S3 remain metal. These rings must not carry the axle clamp load.
The ${BEARING_WIDTH} mm bearing-width measurement replaces the earlier 6.95 mm reference and updates the calculated sleeves.</p>
Do not squash the retainer plates to remove the gap or place shims across bearing seals/inner races.
<figure class="fit-figure"><img src="bearing-fit-02-bearing-and-shims.svg" alt="Step 2: bearing centred in its three-layer core with equal brown front and rear outer-race shim packs, blue and gold retainer IDs and installation order">
<figcaption><a href="bearing-fit-02-bearing-and-shims.svg">Open illustration 2</a>. Final assembled section at 3:1; the rear retainer is fitted only after the shims and bearing. Brown represents outer-race-only shim packs.</figcaption></figure></li>
<li>The 18 mm retainer opening leaves 1.97 mm radial overlap on the measured bearing outer diameter.
The retainer supports the shim; verify the shim touches the <b>outer-race rim only</b>, never the shield/seal or inner race.
The shim keeps the retainer spaced away from the shield.
Keep BT1 and GT1 removable for fitting and maintenance. Keep glue out of the bearing seats and off the bearings/shims.
<figure class="fit-figure"><img src="bearing-fit-03-contact-zones.svg" alt="Step 3: measured bearing envelope, 18 mm retainer opening, maximum 12 mm sleeve diameter and 8 mm bearing bore; geometric overlap and radial clearance labelled">
<figcaption><a href="bearing-fit-03-contact-zones.svg">Open illustration 3</a>. Front-face overlay at 3:1. Brown is the printable PETG ring; red is your measured outer-race boundary. Other race/seal details are not manufacturer-verified; inspect all four faces.</figcaption></figure></li>
<li>The three metal sleeves must contact <b>only bearing inner races</b>. Use a suitable slip fit on the actual 8 mm shaft;
8.1-8.3 mm ID is a starting specification, not a verified fit. OD must fit the measured inner-race contact land
and be <b>at most 12 mm</b>, giving at least 3 mm radial clearance inside the 18 mm retainer openings.
Cut ends must be square. Do not substitute wood tubes or ordinary wide washers inside the passages.
<figure class="fit-figure"><img src="bearing-fit-04-stationary-sleeves.svg" alt="Step 4: individually labelled stationary S1 rear, S2 middle and S3 front metal sleeves between W2, the two bearing inner races and W3, with calculated lengths">
<figcaption><a href="bearing-fit-04-stationary-sleeves.svg">Open illustration 4</a>. Assembled clamp path at 2:1. Sleeve lengths come from the current thickness model; the actual inner-race lands still govern contact.</figcaption></figure></li>
</ol>
<table><thead><tr><th>Stationary sleeve / dimension</th><th>Formula (mm)</th><th>t = 3.000</th><th>t = 3.175</th></tr></thead><tbody>
<tr><td>S1 rear sleeve: W2 rear fixed washer to BB1 rear inner race</td><td>11 + 2.5t - ${BEARING_WIDTH / 2}</td><td>${m3.sleevesMm.rear.toFixed(4)}</td><td>${mEighth.sleevesMm.rear.toFixed(4)}</td></tr>
<tr><td>S2 middle sleeve: BB1 front inner race to GB1 rear inner race</td><td>5t + 12 - ${BEARING_WIDTH}</td><td>${m3.sleevesMm.betweenRotors.toFixed(4)}</td><td>${mEighth.sleevesMm.betweenRotors.toFixed(4)}</td></tr>
<tr><td>S3 front sleeve: GB1 front inner race to front fixed washer</td><td>6 + 2.5t - ${BEARING_WIDTH / 2}</td><td>${m3.sleevesMm.front.toFixed(4)}</td><td>${mEighth.sleevesMm.front.toFixed(4)}</td></tr>
<tr><td>Outer-race shim on each bearing face (four faces total)</td><td>(3t - ${BEARING_WIDTH}) / 2</td><td>${m3.outerRaceShimPerFaceMm.toFixed(4)}</td><td>${mEighth.outerRaceShimPerFaceMm.toFixed(4)}</td></tr>
</tbody></table>
<p><b>These are calculated starting dimensions, not measured hardware dimensions.</b> They assume uniform stock thickness,
negligible glue-line thickness and the bearing seating described above. Measure the actual finished stacks and bearing face positions;
size the sleeves from those measurements. The middle sleeve sets the 12 mm bare-part gap. Increase its length if needed to
preserve at least 5 mm running clearance after real projections, warp and runout; never shorten it to let the stars touch.</p>
<p>W2's nearest face is <b>11 mm behind BT1</b>; W3's nearest face is
<b>6 mm ahead of M</b>. The extra rear clearance accounts for the round handle outside its 3 mm-deep flats.
Check the whole handle against the swept rear hardware envelope, not only the flat at the axle hole.
Within the bearing stack the M8 clamp load passes through <b>sleeves and inner races only</b>, not rotating plywood, outer races or seals.
In the current Bethlehem finish, the stationary plywood carrier C also carries the bolt-head load against W3;
its strength and compression require a physical test.
Check the entire clamp stack before applying locking hardware; do not preload the bearings by overtightening.</p>
<h2>Assemble blue and gold on separate benches / flat cauls</h2>
<ol>
<li>Dry-fit and identify every part using the sheet thumbnails. Remove loose char from bonding faces.
Keep glue overlaps bare wood; do not paint bearing seats or holes. Keep all bearing bores aligned and free of glue.</li>
<li><b>Blue:</b> put H2 with its scored guides facing forward. Glue B1-B8 onto the guides at 45-degree intervals,
with root baselines 90 mm from center. Glue C1 between the roots, <b>in their same plane</b>.
Glue H1 on the front to sandwich the blue roots. <b>H1 and H2 do not glue directly together</b>: the rays/C1 separate them.
Align the four M3 holes and clamp flat. The core is three plywood planes.</li>
<li><b>Gold:</b> put GH with its scored guides facing forward. Glue G1-G8 onto those guides with root baselines 70 mm from center.
Glue C2 between the roots, <b>in their same plane</b>. Glue F on the front, aligning its eight windows with GH,
Neither C1 nor any other blue part is involved. Like blue, the bearing-seat core has three plywood planes.</li>
<li>Align and glue <b>BT2 to H1</b> for blue, and <b>M to F</b> for gold, keeping glue outside the bearing-seat openings.
These are the front outer-race retainers. Do <b>not</b> glue BT1 or GT1 to the rear; the bearing must be insertable from that side.
Let each glued assembly fully cure per the adhesive instructions.</li>
<li>From the open rear of each core, install its front outer-race shim pack, <b>one bearing</b>, then its rear shim pack.
Fit the removable rear retainer: BT1 on H2, GT1 on GH. Check bearing centring and free rotation before final tightening.
Install <b>four M3 bolts per rotor</b>, from BT2's front face for blue or M's front face for gold to that rotor's rear retainer.
Blue bolts terminate at BT1; gold bolts terminate at GT1. No M3 bolt spans both stars.
Use snug, non-crushing clamping and enforce the 3 mm front / 4 mm rear hardware-projection limits.</li>
<li>For the current finish, use the flipped bolt with <b>BH head, C, W3, S3, GB1/gold rotor, S2, BB1/blue rotor,
S1, W2, HANDLE, W1 and N1 rear locking nut</b>, listed front to rear.
Assemble the fixed C/D1/D2/D3 relief using <a href="../bethlehem-star-laser-kit/START-HERE.html">the centre guide</a>.
The sleeve ends contact the appropriate inner-race faces, never rotating wood. Leave both stars free to choose any relative angle.</li>
<li>Follow <a href="../christmas-star-colour-scheme/START-HERE.html">the current deep-blue, gold and baby-blue paint guide</a>,
keeping moving interfaces and glue lands clean. M and F/GH belong mechanically to the gold-ray rotor, regardless of paint colour.
The displayed 22.5-degree ray offset is a convenient pose, not a joint to glue or lock.</li>
</ol>
<h2>Mandatory physical rotation checks before use</h2>
<ol>
<li>Before final locking, hold gold stationary and turn blue through a full 360 degrees in both directions.
Then hold blue and turn gold through a full 360 degrees in both directions. Neither should force the other to turn.</li>
<li>Check all relative angles slowly for rubbing at ray crossings, fastener heads/nuts, hub ends, fixed washers, sleeves and pole bracket.
Confirm at least 5 mm actual rotor-to-rotor clearance after warp, runout and hardware projections; increase spacing if required.</li>
<li>After locking the axle and M3 fasteners, repeat both independent-rotation tests. If either binds or has end play/wobble,
stop and correct bearing fit, sleeve lengths, shims or alignment. Do not solve binding by forcing the rotor or leaving fasteners loose.
Bearing seals have normal drag; this design does not specify a free-spin duration.</li>
<li>Tip holes are 3.5 mm for optional lightweight decorations. Bells, pompoms, ribbons, wiring and other accessories are
<b>not included in the clearance calculation</b>. Add only balanced, light accessories that stay outside the other rotor and bracket's
swept volume, and repeat the complete rotation test. Do not motorize this untested plywood assembly.</li>
</ol>
<h2>Checks performed on the digital design</h2>
<p><b>Centred support geometry:</b> BB1's midpoint coincides with the B/C1 plane, and GB1's midpoint with the G/C2 plane.
The checks verify the six bearing-seat openings, four retainer faces, equal front/rear shim gaps and five-plywood-layer clamp stack per rotor.
This verifies placement, not the bearing's moment stiffness, the wood's strength, or suitability under the actual handling load.</p>
<p><b>Independent rotation of the base mechanism:</b> each of the 26 structural rotor pieces has an assigned rotor and axial layer.
The complete blue envelope, including bounded M3 hardware, ends before the complete gold envelope starts.
Their ${fmt(m.minimumAllAngleClearanceMm)} mm axial separation proves noncontact for <b>all relative rotation angles</b>,
not just the display pose. The check is conditional on actual hardware staying inside its stated envelope; it is not a physical test.</p>
<p><a href="../laser-current/manifest.json">Current manifest</a>: ${currentPartCount} pieces on ${currentSheetCount} sheets.
The base checks cover ${report.productionParts} structural parts and ${report.productionContours} cut contours;
<a href="../bethlehem-star-laser-kit/validation.json">centre-kit checks</a> cover the revised M, accents and fixed relief.
The consolidated manifest checks that each current piece occurs once. No duplicate cut contours, overlapping parts, intersecting holes,
open cut paths, or nested retained islands. All cut geometry stays at least 5 mm inside its sheet.
The narrowest computed retained-wood bridge is <b>${report.minimumWebMm.toFixed(2)} mm</b>
(measured between separate contours, with curved circles sampled for validation). This does not certify physical strength.
The pointer-like flower openings taper to points, but the wood surrounding separate openings keeps the measured bridge.</p>
<p>SVGs use explicit millimeter units and flattened coordinates: no fonts, linked images, use-instances, transforms,
clipping or CSS are required for cutting. The decorative preview and this guide use color and text only for explanation.</p>
<p><a href="validation.json">Digital geometry validation results</a>. Source:
<a href="generate-star.mjs">generate-star.mjs</a> (requires Node.js only).
This guide and preview are reference material, not laser toolpaths.</p>
<p>To regenerate the complete current project from its root, run <code>npm run build</code>, then <code>npm test</code>.
This updates the current guide, front/section illustrations, centre kit and consolidated cutting sheets together.
The published build uses nominal 3 mm stock; changes to material or hardware require reviewing all dependent parts.</p>
</main></body></html>`;
}

function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}
function onSegment(p, a, b) {
  return Math.abs(cross(a, b, p)) < 1e-8 &&
    p[0] >= Math.min(a[0], b[0]) - 1e-8 && p[0] <= Math.max(a[0], b[0]) + 1e-8 &&
    p[1] >= Math.min(a[1], b[1]) - 1e-8 && p[1] <= Math.max(a[1], b[1]) + 1e-8;
}
function intersects(a, b, c, d) {
  const c1 = cross(a, b, c), c2 = cross(a, b, d), c3 = cross(c, d, a), c4 = cross(c, d, b);
  return ((c1 > 0 && c2 < 0 || c1 < 0 && c2 > 0) &&
    (c3 > 0 && c4 < 0 || c3 < 0 && c4 > 0)) ||
    onSegment(c, a, b) || onSegment(d, a, b) || onSegment(a, c, d) || onSegment(b, c, d);
}
function pointSegment(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const length2 = dx * dx + dy * dy;
  if (!length2) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length2));
  return dist(p, [a[0] + t * dx, a[1] + t * dy]);
}
function contains(p, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if (onSegment(p, a, b)) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) &&
      p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
function contourDistance(a, b) {
  let minimum = Infinity;
  for (const [a1, a2] of segments(a)) {
    for (const [b1, b2] of segments(b)) {
      if (intersects(a1, a2, b1, b2)) return 0;
      minimum = Math.min(minimum, pointSegment(a1, b1, b2), pointSegment(a2, b1, b2),
        pointSegment(b1, a1, a2), pointSegment(b2, a1, a2));
    }
  }
  return minimum;
}
function validateSimple(pts, label) {
  const edges = segments(pts);
  for (let i = 0; i < edges.length; i++) {
    assert(dist(...edges[i]) > 1e-6, `${label}: zero-length edge ${i}`);
    for (let j = i + 2; j < edges.length; j++) {
      if (i === 0 && j === edges.length - 1) continue;
      assert(!intersects(...edges[i], ...edges[j]), `${label}: self-intersection at edges ${i}, ${j}`);
    }
  }
}
function validatePart(part) {
  const outer = pointsOf(part.outer);
  validateSimple(outer, `${part.id} outline`);
  const holes = part.holes.map(pointsOf);
  let minimum = Infinity;
  let closest = '';
  const update = (distance, label) => {
    if (distance < minimum) { minimum = distance; closest = label; }
  };
  for (let i = 0; i < holes.length; i++) {
    validateSimple(holes[i], `${part.id} hole ${i}`);
    assert(holes[i].every(p => contains(p, outer)), `${part.id}: hole ${i} not contained`);
    update(contourDistance(outer, holes[i]), `outline / hole ${i}`);
    for (let j = 0; j < i; j++) {
      assert(!contains(holes[i][0], holes[j]) && !contains(holes[j][0], holes[i]),
        `${part.id}: nested holes ${i}/${j}`);
      update(contourDistance(holes[i], holes[j]), `holes ${i} / ${j}`);
    }
  }
  assert(minimum >= 3, `${part.id}: wood bridge ${minimum.toFixed(4)} mm at ${closest}, below 3 mm`);
  for (const line of part.engrave) {
    for (let i = 0; i < line.length - 1; i++) {
      for (let k = 0; k <= 10; k++) {
        const p = add(mul(line[i], 1 - k / 10), mul(line[i + 1], k / 10));
        assert(contains(p, outer) && !holes.some(h => contains(p, h)),
          `${part.id}: engraving crosses an opening or exterior at ${p}`);
      }
    }
  }
  return { id: part.id, name: part.name, minimumWebMm: n(minimum), closestContours: closest,
    holes: holes.length, closedContours: holes.length + 1 };
}
function validateSheet(sheet) {
  const width = sheet.width ?? W, height = sheet.height ?? H;
  let minimumMargin = Infinity, minimumGap = Infinity;
  const signatures = new Set();
  for (const item of sheet.items) {
    for (const shape of [item.outer, ...item.holes]) {
      const signature = JSON.stringify(shape);
      assert(!signatures.has(signature), `${sheet.name}: duplicate cut contour`);
      signatures.add(signature);
      for (const [x, y] of pointsOf(shape)) {
        const margin = Math.min(x, y, width - x, height - y);
        assert(margin >= 5 - 1e-6, `${sheet.name}/${item.name}: margin ${margin}`);
        minimumMargin = Math.min(minimumMargin, margin);
      }
    }
  }
  for (let i = 0; i < sheet.items.length; i++) {
    for (let j = 0; j < i; j++) {
      const a = pointsOf(sheet.items[i].outer), b = pointsOf(sheet.items[j].outer);
      assert(!contains(a[0], b) && !contains(b[0], a), `${sheet.name}: nested parts`);
      const gap = contourDistance(a, b);
      assert(gap >= 5, `${sheet.name}: part spacing ${gap.toFixed(4)} mm below 5 mm`);
      minimumGap = Math.min(minimumGap, gap);
    }
  }
  return { file: sheet.name, widthMm: width, heightMm: height, parts: sheet.items.length,
    minimumSheetMarginMm: n(minimumMargin), minimumPartGapMm: Number.isFinite(minimumGap) ? n(minimumGap) : null };
}

function validateMechanism(t, production) {
  const m = mechanism(t);
  assert.equal(m.bearingCount, 2);
  assert.equal(m.bearingsPerRotor, 1);
  assert(m.outerRaceShimPerFaceMm >= 0, 'Bearing is longer than its structural core pocket.');
  assert(Object.values(m.sleevesMm).every(length => length > 0), 'Invalid inner-race sleeve length.');
  const components = production.map(item => ({
    id: item.name, rotor: item.rotor, zMm: layerRange(item, t),
  }));
  const expected = {
    blue: ['H1', 'H2', 'C1', 'BT1', 'BT2', ...Array.from({ length: 8 }, (_, i) => `B${i + 1}`)],
    gold: ['GH', 'C2', 'F', 'M', 'GT1', ...Array.from({ length: 8 }, (_, i) => `G${i + 1}`)],
  };
  for (const rotor of ['blue', 'gold']) {
    assert.deepEqual(components.filter(c => c.rotor === rotor).map(c => c.id).sort(), expected[rotor].sort(),
      `Incorrect ${rotor} rotor ownership.`);
    const boltParts = production.filter(item => item.rotor === rotor && ![B, G].includes(item.part));
    assert.equal(boltParts.length, 5, 'Incorrect independent five-layer clamp stack.');
    for (const item of boltParts) {
      const holes = item.part.holes.filter(h => h.type === 'circle' && h.r === 1.7);
      assert.deepEqual(holes, boltHoles(), `Misaligned separate-rotor fastener holes: ${item.name}`);
    }
  }
  const bearingSupport = [];
  for (const [rotor, pocketParts, retainerIds, faces] of [
    ['blue', [H2, C1, H1], ['BT1', 'BT2'], m.blueBearingFacesZMm],
    ['gold', [GH, C2, F], ['GT1', 'M'], m.goldBearingFacesZMm],
  ]) {
    const offset = rotor === 'gold' ? m.goldStartZMm : 0;
    const center = (faces[0] + faces[1]) / 2;
    assert(Math.abs(center - (offset + 2.5 * t)) < 0.0001,
      `${rotor}: bearing is not centred in the ray plane.`);
    assert(Math.abs(faces[1] - faces[0] - BEARING_WIDTH) < 0.0001);
    assert(Math.abs(faces[0] - (offset + t) - m.outerRaceShimPerFaceMm) < 0.0001);
    assert(Math.abs(offset + 4 * t - faces[1] - m.outerRaceShimPerFaceMm) < 0.0001);
    for (const part of pocketParts) {
      assert.deepEqual(part.holes[0], circle(0, 0, BORE / 2), `${part.id}: incorrect bearing seat.`);
    }
    for (const id of retainerIds) {
      const item = production.find(item => item.name === id);
      assert(item, `Missing bearing retainer ${id}`);
      assert.deepEqual(item.part.holes[0], circle(0, 0, 9), `${id}: incorrect outer-race opening.`);
    }
    bearingSupport.push({ rotor, pocketPartIds: pocketParts.map(part => part.id), retainerIds,
      bearingCenterZMm: n(center), rayPlaneCenterZMm: n(offset + 2.5 * t),
      pocketZMm: [n(offset + t), n(offset + 4 * t)], status: 'passed' });
  }
  for (const b of components.filter(c => c.rotor === 'blue')) {
    for (const g of components.filter(c => c.rotor === 'gold')) {
      assert(g.zMm[0] - b.zMm[1] >= INTER_ROTOR_GAP - 1e-6,
        `Intersecting swept plywood envelopes: ${b.id}/${g.id}`);
    }
  }
  const clearance = m.goldEnvelopeZMm[0] - m.blueEnvelopeZMm[1];
  assert(clearance >= 5 - 1e-6, 'Rotating fastener envelopes leave less than 5 mm clearance.');
  assert(m.blueEnvelopeZMm[0] - m.stationaryWasherFacesZMm[0] >= 2 - 1e-6);
  assert(m.stationaryWasherFacesZMm[1] - m.goldEnvelopeZMm[1] >= 3 - 1e-6);
  const sleeveSum = Object.values(m.sleevesMm).reduce((a, b) => a + b, 0) + 2 * BEARING_WIDTH;
  assert(Math.abs(sleeveSum - m.stationaryWasherFaceSpanMm) < 0.0002, 'Axle inner-race stack does not close.');
  assert.equal((18 - 12) / 2, 3, 'Insufficient sleeve-to-retainer radial clearance.');
  return { ...m, status: 'passed', components, bearingSupport, proof:
    'One bearing is centred in each three-layer structural core and ray plane. Rotor axial swept envelopes are disjoint for all relative angles. Actual bearing suitability, stiffness, fit and runout require physical testing.' };
}

fs.mkdirSync(OUT, { recursive: true });
const partReports = parts.map(validatePart);
const sheetReports = [...sheets, couponSheet].map(validateSheet);
const production = sheets.flatMap(s => s.items);
assert.equal(sheets.length, 6, 'The production layout must use exactly six sheets.');
assert.equal(new Set(production.map(item => item.name)).size, production.length,
  'Every production part must have a unique assembly ID.');
const counts = Object.fromEntries(parts.filter(p => p.id !== 'Q')
  .map(p => [p.id, production.filter(item => item.part === p).length]));
assert.deepEqual(counts, { B: 8, G: 8, H1: 1, H2: 1, C1: 1, C2: 1, GH: 1, F: 1, M: 1, T: 3 });
assert.equal(production.length, 26);
const mechanismReport = validateMechanism(THICKNESS, production);
const mountReport = handleMount(mechanismReport);
const thicknessChecks = [...new Set([2.8, 3, 3.175, 3.3, THICKNESS])].map(t => {
  const checked = validateMechanism(t, production);
  const mounted = handleMount(checked);
  return { thicknessMm: t, status: checked.status, minimumAllAngleClearanceMm: checked.minimumAllAngleClearanceMm,
    mountStatus: mounted.status, nominalThreadProjectionMm: mounted.frontThreadProjectionMm,
    measuredSmoothShankAcceptanceMm: mounted.measuredSmoothShankAcceptanceMm };
});
const assembledRays = Array.from({ length: 8 }, (_, i) => place(B, 0, 0, i * 45));
const allBluePoints = assembledRays.flatMap(p => pointsOf(p.outer));
const bounds = [
  Math.min(...allBluePoints.map(p => p[0])), Math.min(...allBluePoints.map(p => p[1])),
  Math.max(...allBluePoints.map(p => p[0])), Math.max(...allBluePoints.map(p => p[1])),
];
assert.deepEqual(bounds, [-275, -275, 275, 275]);
for (const part of [B, G]) {
  const angles = Array.from({ length: 8 }, (_, i) => place(part, 0, 0, i * 45));
  for (let i = 0; i < angles.length; i++) {
    for (let j = 0; j < i; j++) {
      assert(contourDistance(pointsOf(angles[i].outer), pointsOf(angles[j].outer)) > 0,
        `${part.id}: assembled same-plane rays collide`);
    }
  }
  const filler = part === B ? C1 : C2;
  for (const item of angles) assert(contourDistance(pointsOf(item.outer), pointsOf(filler.outer)) >= 2.9,
    `${part.id}: central filler clearance below 2.9 mm`);
}
const assembledGold = Array.from({ length: 8 }, (_, i) => place(G, 0, 0, 22.5 + i * 45));
for (const window of windows) {
  for (const ray of assembledGold) {
    const opening = pointsOf(window), outline = pointsOf(ray.outer);
    assert(!contains(opening[0], outline) && !contains(outline[0], opening),
      'A gold ray blocks a gold window.');
    assert(contourDistance(opening, outline) >= 3, 'A gold root intrudes into a window.');
  }
}
function validateReferenceScales(front, side) {
  const pageScale = svg => {
    const match = svg.match(/<svg\b[^>]*width="([\d.]+)mm"[^>]*height="([\d.]+)mm"[^>]*viewBox="([^"]+)"/);
    assert(match, 'Reference SVG must have explicit millimeter page dimensions.');
    const box = match[3].split(' ').map(Number);
    const sx = Number(match[1]) / box[2], sy = Number(match[2]) / box[3];
    assert(Math.abs(sx - sy) < 1e-9, 'Reference page scales X and Y differently.');
    return sx;
  };
  const frontScale = pageScale(front), sideScale = pageScale(side);
  assert.equal(frontScale, 1, 'Front reference must be 1:1.');
  const views = [...side.matchAll(/data-view-scale="([\d.]+)" transform="translate\([^"]+\) scale\(([\d.]+)\)"/g)];
  assert.equal(views.length, 3, 'Overall, centre and handle reference views must have uniform transforms.');
  const scales = views.map(match => {
    assert.equal(Number(match[1]), Number(match[2]), 'View scale label disagrees with its transform.');
    return sideScale * Number(match[2]);
  });
  assert.deepEqual(scales, [0.5, 3, 3], 'Reference views must use 1:2, 3:1 and 3:1 physical scales.');
  const s2 = side.match(/data-model-id="S2" data-model-z-mm="([^"]+)" data-model-diameter-mm="([^"]+)" data-hardware-id="S2"/);
  assert(s2, 'Centre view must identify the actual S2 geometry.');
  const [a, b] = s2[1].split(' ').map(Number);
  assert(Math.abs(b - a - mechanismReport.sleevesMm.betweenRotors) < 1e-9,
    'Drawn S2 length disagrees with the mechanism.');
  assert.equal(Number(s2[2]), 12, 'S2 drawing must use the stated maximum outside envelope.');
  for (const [id, expected] of [['S1', mechanismReport.sleevesMm.rear], ['S3', mechanismReport.sleevesMm.front]]) {
    const match = side.match(new RegExp(`data-model-id="${id}" data-model-z-mm="([^"]+)" data-model-diameter-mm="12" data-hardware-id="${id}"`));
    assert(match, `Centre view must identify ${id}.`);
    const [start, end] = match[1].split(' ').map(Number);
    assert(Math.abs(end - start - expected) < 0.0002, `${id} drawn length differs from its hardware calculation.`);
  }
  assert(side.includes(`data-seat-width-mm="${fmt(mountReport.seatToSeatMm)}"`),
    'Handle section must identify the calculated seat-to-seat thickness.');
  assert(/id="fixed-axle-front"[^>]*r="4"/.test(front), 'Front axle must have the measured 8 mm diameter.');
  assert(new RegExp(`id="printed-cover-front"[^>]*r="${COVER_OD / 2}"`).test(front),
    'Front cover must have its stated nominal diameter.');
  return { status: 'passed', frontScale, overallSideScale: scales[0], centreDetailScale: scales[1],
    handleSectionScale: scales[2],
    sameScaleInBothAxes: true, s2LengthMm: n(b - a), sleeveIllustratedMaximumOdMm: 12,
    sleeveIllustratedNominalIdMm: 8.2 };
}
const frontView = assemblySvg();
const sideView = sideViewSvg();
const bearingFitViews = bearingFitIllustrations(mechanismReport);
for (const view of bearingFitViews) {
  assert(view.svg.includes('width="260mm" height="150mm" viewBox="0 0 1040 600"'),
    'Bearing-fit illustrations require uniform physical page scales.');
  const scales = [...view.svg.matchAll(/data-fit-scale="([\d.]+)" transform="translate\([^"]+\) scale\(([\d.]+)\)"/g)];
  assert(scales.length > 0 && scales.every(match => match[1] === match[2]),
    'Bearing-fit geometry must use uniform, labelled scale transforms.');
  for (const match of view.svg.matchAll(/data-fit-id="([^"]+)" data-fit-range-mm="([^"]+)" data-fit-od-mm="([^"]+)" data-fit-bore-mm="([^"]+)"/g)) {
    const [a, b] = match[2].split(' ').map(Number);
    assert(b > a && Number(match[3]) > Number(match[4]), 'Invalid illustrated annular profile.');
    const item = production.find(item => item.name === match[1]);
    if (item) {
      assert.equal(Number(match[3]), item.part.outer.r * 2, `${match[1]} drawn OD differs from the cutting part.`);
      assert.equal(Number(match[4]), item.part.holes[0].r * 2, `${match[1]} drawn bore differs from the cutting part.`);
      assert(Math.abs(b - a - THICKNESS) < .0002, `${match[1]} drawn thickness differs from the model.`);
    }
    if (match[1].endsWith('outer-shim')) assert(Math.abs(b - a - mechanismReport.outerRaceShimPerFaceMm) < .0002);
    if (['BB1', 'GB1'].includes(match[1])) assert(Math.abs(b - a - BEARING_WIDTH) < .0002);
    const sleeve = { S1: 'rear', S2: 'betweenRotors', S3: 'front' }[match[1]];
    if (sleeve) assert(Math.abs(b - a - mechanismReport.sleevesMm[sleeve]) < .0002);
  }
}
const referenceDrawingScales = validateReferenceScales(frontView, sideView);
const diagramPartIds = [...sideView.matchAll(/data-part-ids="([^"]+)"/g)]
  .flatMap(match => match[1].split(' ')).sort();
assert.deepEqual(diagramPartIds, production.map(item => item.name).sort(),
  'The layer table must label every plywood piece exactly once.');
const diagramHardwareIds = [...sideView.matchAll(/data-hardware-id="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(diagramHardwareIds, ['BH', 'W1', 'W2', 'S1', 'BB1', 'S2', 'GB1', 'S3', 'W3', 'N1', 'CAP1'],
  'The diagram must label the rear-to-front metal hardware stack.');
const report = {
  status: 'passed',
  revision: MOUNT_REVISION,
  cuttingRevision: REVISION,
  drawingRevision: 'IR4-PETG-SHIM-CAD',
  units: 'mm',
  plywoodNominalThicknessMm: THICKNESS,
  assembledEnvelopeMm: { width: 550, height: 550 },
  maximumSweptDiameterMm: n(2 * Math.max(...allBluePoints.map(p => Math.hypot(...p)))),
  bearingMeasuredMm: { innerDiameter: 8, outerDiameter: 21.94, width: BEARING_WIDTH,
    outerRaceBoundaryDiameter: SHIM.outerRaceBoundaryDiameterMm },
  bearingSeatNominalMm: BORE,
  hubMountPatternMm: { square: 50, clearanceDiameter: 3.4 },
  retainerOpeningDiameterMm: 18,
  mechanism: mechanismReport,
  handleMount: mountReport,
  mechanismThicknessChecks: thicknessChecks,
  diagramLabels: { status: 'passed', plywoodPieceIds: diagramPartIds, hardwareIds: diagramHardwareIds },
  referenceDrawingScales,
  bearingFitIllustrations: {
    status: 'passed', files: bearingFitViews.map(view => view.name),
    stepNumbers: bearingFitViews.map(view => view.step),
    physicalScales: [3, 3, 3, 2],
    drawingSource: 'current production-part bores, plate diameters and mechanism dimensions',
    caveat: 'Bearing envelope and user-measured outer-race boundary; remaining race/seal/contact-land widths are not invented.',
  },
  productionParts: production.length,
  productionContours: production.reduce((sum, p) => sum + p.holes.length + 1, 0),
  sheetCount: sheets.length,
  minimumWebMm: Math.min(...partReports.filter(p => p.id !== 'Q').map(p => p.minimumWebMm)),
  counts, partReports, sheetReports,
  checks: ['simple closed cut contours', 'contained disjoint openings', 'no nested retained islands',
    'minimum 3 mm retained bridges', 'minimum 5 mm sheet margins', 'minimum 5 mm part spacing',
    'no duplicate cut contours', 'engraving stays on retained wood', 'production part counts',
    '550 x 550 mm assembled ray envelope', 'same-plane assembled rays do not collide',
    'central infills clear same-plane ray roots', '26 pieces assigned to exactly two independent rotors',
    'separate five-layer blue and gold M3 clamp stacks',
    'all-angle swept envelopes separated by at least 5 mm including bounded fastener projections',
    'one bearing centred in each structural core and ray plane', 'two-bearing inner-race sleeve stack closes',
    'equal front and rear outer-race shim gaps', 'gold windows remain clear through both plates and the ray layer',
    'thickness checks at 2.8, 3.0, 3.175 and 3.3 mm',
    'all 26 plywood IDs labelled exactly once in the axial-order table',
    'both bearings, three sleeves, three washers, bolt head, locking nut and TPU cap labelled',
    'front reference at 1:1, overall side at 1:2, centre and handle sections at 3:1',
    'same geometric scale in both axes and all three sleeves dimensioned',
    'flat seats support the washers and unflattened handle clears rear rotating hardware',
    'nominal bolt covers bearing journals and engages front nut; actual bolt screening remains mandatory'],
  caveat: 'Digital geometry only; no physical cut, load test, kerf calibration or hardware fit has been performed.',
};
report.cap1 = generateCap1({ outDir: path.join(OUT, 'CAP1'), report });
report.printedShims = generateShims({ outDir: path.join(OUT, 'SHIMS'),
  plywoodThicknessMm: THICKNESS, bearingWidthMm: BEARING_WIDTH });
assert.equal(report.printedShims.thicknessMm, mechanismReport.outerRaceShimPerFaceMm);
for (const sheet of [...sheets, couponSheet]) writeCutSvg(sheet);
for (const obsoleteName of [
  'sheet-03-rays.svg',
  'sheet-04-rays.svg',
  'sheet-05-front-backing-and-medallion.svg',
  'sheet-06-rear-backing-and-bearing-hub.svg',
  'sheet-07-window-ring-and-central-infills.svg',
  'sheet-04-front-backing-and-medallion.svg',
  'sheet-05-rear-backing-and-bearing-hub.svg',
  'sheet-06-window-ring-and-central-infills.svg',
  'sheet-05-blue-front-and-hub-laminates.svg',
  'sheet-06-gold-window-plates-and-retainers.svg',
]) {
  const obsoletePath = path.join(OUT, obsoleteName);
  if (fs.existsSync(obsoletePath)) fs.unlinkSync(obsoletePath);
}
fs.writeFileSync(path.join(OUT, 'assembly-preview.svg'), frontView);
fs.writeFileSync(path.join(OUT, 'independent-rotation-side-view.svg'), sideView);
for (const view of bearingFitViews) fs.writeFileSync(path.join(OUT, view.name), view.svg);
fs.writeFileSync(path.join(OUT, 'validation.json'), JSON.stringify(report, null, 2) + '\n');
const currentCentre = JSON.parse(fs.readFileSync(path.join(OUT, '..', 'bethlehem-star-laser-kit', 'design-inputs.json'), 'utf8'));
fs.writeFileSync(path.join(OUT, 'current-assembly-side.svg'), currentSideView(report, currentCentre,
  [...rotorLayers('blue', THICKNESS), ...rotorLayers('gold', THICKNESS)]));
fs.writeFileSync(path.join(OUT, 'START-HERE.html'), instructionsHtml(report, currentCentre));
console.log(JSON.stringify({ outputDirectory: OUT, parts: production.length, sheets: sheets.length,
  closedCutContours: report.productionContours, minimumWoodBridgeMm: report.minimumWebMm,
  bearingSeatNominalMm: BORE, revision: report.revision, bearings: mechanismReport.bearingCount,
  handleMountStatus: mountReport.status,
  allAngleClearanceMm: mechanismReport.minimumAllAngleClearanceMm, status: report.status }, null, 2));
