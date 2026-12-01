import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const out = path.dirname(fileURLToPath(import.meta.url));
const input = JSON.parse(fs.readFileSync(path.join(out, 'design-inputs.json'), 'utf8'));
assert.equal(input.units, 'mm');
assert.equal(input.plywoodThicknessMm, 3);
const n = v => Number(v.toFixed(5));
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const polyD = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join(' ') + ' Z';
const polygon = points => ({ type: 'polygon', points, d: polyD(points) });
function circle(r, x = 0, y = 0) {
  return { type: 'circle', r, x, y,
    points: Array.from({ length: 256 }, (_, i) => [x + r * Math.cos(i * Math.PI / 128), y + r * Math.sin(i * Math.PI / 128)]),
    d: `M${n(x + r)} ${n(y)} A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y + r)} A${n(r)} ${n(r)} 0 0 1 ${n(x - r)} ${n(y)} A${n(r)} ${n(r)} 0 0 1 ${n(x)} ${n(y - r)} A${n(r)} ${n(r)} 0 0 1 ${n(x + r)} ${n(y)} Z` };
}
const star = (outer, inner) => polygon(Array.from({ length: 16 }, (_, i) =>
  polar(i % 2 ? inner : outer, -Math.PI / 2 + i * Math.PI / 8)));
const hex = af => polygon(Array.from({ length: 6 }, (_, i) => polar(af / Math.sqrt(3), Math.PI / 6 + i * Math.PI / 3)));
const shift = (shape, x, y) => shape.type === 'circle' ? circle(shape.r, shape.x + x, shape.y + y) :
  polygon(shape.points.map(([a, b]) => [a + x, b + y]));
function segmentDistance(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return distance(p, [a[0] + u * dx, a[1] + u * dy]);
}
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function onSegment(p, a, b) {
  return Math.abs(cross(a, b, p)) < 1e-8 && segmentDistance(p, a, b) < 1e-8;
}
const intersects = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < -1e-12 &&
  cross(c, d, a) * cross(c, d, b) < -1e-12 || onSegment(c, a, b) || onSegment(d, a, b) ||
  onSegment(a, c, d) || onSegment(b, c, d);
const loopsCross = (a, b) => a.some((p, i) => b.some((q, j) =>
  intersects(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
function contains(p, loop) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[j], b = loop[i];
    if (onSegment(p, a, b)) return true;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}
const boundaryDistance = (p, loop) => Math.min(...loop.map((a, i) => segmentDistance(p, a, loop[(i + 1) % loop.length])));
const loopGap = (a, b) => Math.min(...a.map(p => boundaryDistance(p, b)), ...b.map(p => boundaryDistance(p, a)));
function simple(shape, id) {
  const p = shape.points;
  for (let i = 0; i < p.length; i++) {
    assert(distance(p[i], p[(i + 1) % p.length]) > .000001, `Zero edge: ${id}`);
    for (let j = i + 1; j < p.length; j++) {
      if (j === i + 1 || i === 0 && j === p.length - 1) continue;
      assert(!intersects(p[i], p[(i + 1) % p.length], p[j], p[(j + 1) % p.length]), `Self intersection: ${id}`);
    }
  }
}
const screwCentres = [[-25, -25], [-25, 25], [25, -25], [25, 25]];
assert.equal(input.screwSquareMm, 50);
const parts = [
  { id: 'M', name: 'Rotating medallion REPLACEMENT', outline: circle(input.medallionDiameterMm / 2),
    holes: [circle(input.medallionCentreHoleMm / 2), ...screwCentres.map(([x, y]) => circle(input.screwHoleMm / 2, x, y))],
    engrave: [circle(input.borderRadiusMm)], color: '#12375c', at: [77, 77] },
  { id: 'C', name: 'Hidden stationary carrier', outline: circle(input.carrierDiameterMm / 2),
    holes: [circle(input.carrierHoleMm / 2)], engrave: [], color: '#b89a6d', at: [226, 210] },
  ...input.starRadiiMm.map(([outer, inner], i) => ({
    id: `D${i + 1}`, name: ['Large fixed star', 'Middle fixed star', 'Solid fixed front star'][i],
    outline: star(outer, inner), holes: i < 2 ? [hex(input.hexAcrossFlatsMm)] : [], engrave: [],
    color: i === 1 ? '#ead6a9' : '#d4a638', at: [[226, 77], [375, 77], [77, 226]][i],
  })),
];
const accents = Array.from({ length: 8 }, (_, i) => ({ id: `MS${i + 1}`, name: 'Small rotating glue-on star',
  outline: star(input.accentOuterRadiusMm, input.accentInnerRadiusMm), holes: [], engrave: [],
  color: '#f3d880', at: [325 + i % 4 * 25, 189 + Math.floor(i / 4) * 31] }));
const plywood = [...parts, ...accents];
let minimumHoleWeb = Infinity, minimumPieceGap = Infinity;
for (const part of plywood) {
  simple(part.outline, part.id);
  for (const hole of part.holes) {
    simple(hole, part.id + ' hole');
    assert(hole.points.every(p => contains(p, part.outline.points)) &&
      !loopsCross(hole.points, part.outline.points), `Hole outside ${part.id}`);
    minimumHoleWeb = Math.min(minimumHoleWeb, loopGap(hole.points, part.outline.points));
  }
  for (let i = 0; i < part.holes.length; i++) for (let j = 0; j < i; j++) {
    const a = part.holes[i].points, b = part.holes[j].points;
    assert(!loopsCross(a, b) && !contains(a[0], b) && !contains(b[0], a), `Overlapping holes in ${part.id}`);
  }
}
for (const [pieces, width, height] of [[plywood, 498, 304.8]]) {
  for (const p of pieces) {
    const outline = shift(p.outline, ...p.at).points;
    assert(outline.every(([x, y]) => x >= 5 && x <= width - 5 && y >= 5 && y <= height - 5), `Sheet margin: ${p.id}`);
    for (const q of pieces) if (q !== p) {
      const other = shift(q.outline, ...q.at).points;
      assert(!loopsCross(outline, other) && !contains(outline[0], other) && !contains(other[0], outline), `Sheet overlap: ${p.id}/${q.id}`);
      const gap = loopGap(outline, other);
      minimumPieceGap = Math.min(minimumPieceGap, gap);
      assert(gap >= 5, `Cutting separation: ${p.id}/${q.id}`);
    }
  }
}
const [m, carrier, d1, d2, d3] = parts;
for (const [upper, lower] of [[d2, d1], [d3, d2]]) {
  assert(upper.outline.points.every(p => contains(p, lower.outline.points)) &&
    !loopsCross(upper.outline.points, lower.outline.points), `Unsupported ${upper.id} outside its lower star`);
}
for (const p of circle(input.protectedCentreRadiusMm).points) assert(contains(p, d3.outline.points));
assert(carrier.outline.points.every(p => contains(p, d1.outline.points)));
assert.equal(d3.holes.length, 0);
assert.equal(input.carrierHoleMm, 7.7);
assert.equal(input.hexAcrossFlatsMm, 12.8);
assert.equal(carrier.holes[0].r * 2, input.carrierHoleMm);
for (const p of [d1, d2]) {
  assert.equal(n(Math.max(...p.holes[0].points.map(v => v[0])) - Math.min(...p.holes[0].points.map(v => v[0]))), input.hexAcrossFlatsMm);
}
assert.equal(input.accentThicknessMm, input.plywoodThicknessMm);
for (const p of accents) {
  assert(shift(p.outline, ...p.at).points.every(([x, y]) => x >= 310 && x <= 440 && y >= 168 && y <= 283),
    `Small star outside the former coupon area: ${p.id}`);
}
assert.equal(n(input.plywoodThicknessMm * 2 - input.assumedBoltHeadHeightMm), .5);
assert.equal(input.accentCentresMm.length, accents.length);
for (const [x, y] of input.accentCentresMm) {
  assert(Math.abs(Math.hypot(x, y) - 52) < .001);
  assert(shift(accents[0].outline, x, y).points.every(p => contains(p, m.outline.points) && Math.hypot(...p) > 40));
}
const escape = text => String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
function toolpaths(p, at = p.at) {
  return `<g data-part-id="${p.id}"><g data-operation="engrave" fill="none" stroke="#0000ff" stroke-width="0.15">${p.engrave.map(s =>
    `<path d="${shift(s, ...at).d}"/>`).join('')}</g><g data-operation="cut" fill="none" stroke="#ff0000" stroke-width="0.1">${[...p.holes, p.outline].map(s =>
    `<path d="${shift(s, ...at).d}"/>`).join('')}</g></g>`;
}
const header = (w, h, title) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><title>${escape(title)}</title><desc>${input.revision}. Actual closed vector toolpaths in millimetres, 1:1. Red through-cut, blue line engrave. No sheet frame, text or raster artwork is cut. No kerf compensation. Nominal geometry only; measure hardware and test material first.</desc>`;
const files = [
  ['CUT-01-plywood.svg', 498, 304.8, plywood, 'M replacement, C carrier, D1-D3 and eight small glue-on stars; one 3 mm birch sheet; no coupon'],
  ['CUT-M-only.svg', 154, 154, [{ ...m, at: [77, 77] }], 'Optional M replacement ONLY; do not duplicate M from CUT-01'],
];
for (const [name, w, h, pieces, title] of files) {
  fs.writeFileSync(path.join(out, name), header(w, h, title) + pieces.map(p => toolpaths(p)).join('') + '</svg>\n');
}
const refFace = p => [p.outline, ...p.holes].map(s => s.d).join(' ');
fs.writeFileSync(path.join(out, 'GLUE-PLACEMENT-reference.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="164mm" height="164mm" viewBox="-82 -82 164 164"><title>1:1 glue placement for the eight small stars on M - NOT a laser file</title><desc>Print at 100 percent, no fit-to-page. The reference square centres are 50 mm apart. Small star centres follow the former engraved crosses. Do not engrave this reference onto M.</desc><rect x="-82" y="-82" width="164" height="164" fill="#fffaf0"/><path d="${refFace(m)}" fill="#12375c" fill-rule="evenodd"/><path d="${m.engrave[0].d}" fill="none" stroke="#f3d880" stroke-width=".4"/>${input.accentCentresMm.map(([x, y], i) => `<path d="${shift(accents[i].outline, x, y).d}" fill="#f3d880" stroke="#9c7836" stroke-width=".1"/>`).join('')}</svg>\n`);
const referenceFace = `<path d="${refFace(m)}" fill="${m.color}" fill-rule="evenodd"/><path d="${m.engrave[0].d}" fill="none" stroke="#f3d880" stroke-width=".4"/>${input.accentCentresMm.map(([x, y], i) => `<path d="${shift(accents[i].outline, x, y).d}" fill="#f3d880" stroke="#9c7836" stroke-width=".1"/>`).join('')}`;
fs.writeFileSync(path.join(out, 'appearance-preview.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="300mm" height="150mm" viewBox="0 0 900 450"><title>${input.revision}: assembled face and revised M, reference only</title><desc>Appearance reference, not a cut file. All pieces including eight 8 mm star accents use the same nominal 3 mm birch. Carrier bore ${input.carrierHoleMm} mm; two hex pockets ${input.hexAcrossFlatsMm} mm across flats.</desc><defs><filter id="shadow" x="-35%" y="-35%" width="170%" height="170%"><feDropShadow dx=".55" dy=".8" stdDeviation=".55" flood-opacity=".28"/></filter></defs><rect width="900" height="450" fill="#f3efe7"/><g transform="translate(225 205) scale(2)">${referenceFace}${parts.slice(1).map(p => `<path d="${refFace(p)}" fill="${p.color}" fill-rule="evenodd" stroke="#715535" stroke-width=".1" filter="url(#shadow)"/>`).join('')}</g><g transform="translate(675 205) scale(2)">${referenceFace}</g><g font-family="Arial,sans-serif" fill="#263544" text-anchor="middle"><text x="225" y="35" font-size="24">Assembled front</text><text x="675" y="35" font-size="24">Rotating M with eight glued stars</text><text x="450" y="385" font-size="19">Same 3 mm birch sheet for all 13 pieces; no cutting coupon.</text><text x="450" y="417" font-size="18">Carrier hole: ${input.carrierHoleMm} mm / hex pockets: ${input.hexAcrossFlatsMm} mm AF / maximum fixed stack: 12 mm</text></g></svg>\n`);
const sheetMap = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 498 304.8" role="img" aria-label="Plywood sheet map, not a cut file"><rect width="498" height="304.8" fill="#e2c89b"/>${plywood.map(p =>
  `<path d="${[p.outline, ...p.holes].map(s => shift(s, ...p.at).d).join(' ')}" fill="${p.color}" fill-rule="evenodd" stroke="#715535" stroke-width=".3"/><text x="${p.at[0]}" y="${p.at[1] + (p.id.startsWith('MS') ? 11 : 2)}" text-anchor="middle" fill="${p.id === 'M' ? '#fff' : '#263544'}" font-family="Arial,sans-serif" font-size="${p.id.startsWith('MS') ? 5 : 7}">${p.id}</text>`).join('')}</svg>`;
fs.writeFileSync(path.join(out, 'START-HERE.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Bethlehem-star laser SVG kit</title><style>body{margin:0;background:#f3efe7;color:#263544;font:18px/1.5 system-ui,sans-serif}main{max-width:1250px;margin:auto;padding:28px}h1,h2{line-height:1.2}img,svg{max-width:100%;height:auto}table{border-collapse:collapse;width:100%}td,th{border:1px solid #c8b99a;padding:9px;text-align:left}.note{border-left:5px solid #a04d30;background:#fff5da;padding:15px 20px}a{color:#145b8b}code{font-size:.92em}</style><main>
<h1>Bethlehem-star laser SVG kit</h1><p><b>These CUT files contain actual machine-importable vector paths, not pictures.</b> Use the cutting SVGs below, not the assembly or placement illustrations. Dimensions are nominal; fit, glue and physical load tests remain necessary.</p>
<div class="note"><b>Building the complete project?</b> Use <a href="../START-HERE.html">the project start page</a> and cut only the seven sheets in <a href="../laser-current/manifest.json">the current manifest</a>. Sheet 07 already contains every part on CUT-01 below. Do not cut both sets. This guide remains the current centre-assembly reference.</div>
<h2>Files to cut</h2><table><tr><th>File</th><th>Contents</th><th>Material / document size</th></tr>
<tr><td><a href="CUT-01-plywood.svg">CUT-01-plywood.svg</a></td><td>One revised M, carrier C, fixed stars D1/D2/D3, and eight small glue-on stars MS1-MS8</td><td>All on one 3 mm birch sheet; 498 x 304.8 mm</td></tr></table>
<p><b>Cut CUT-01 once: all 13 pieces are included. There is no cutting coupon.</b> The eight small stars occupy the former coupon area on the same plywood sheet. No separate-material star sheet is needed.</p>
<p>These are the new front-assembly parts, not a replacement for the entire original six-sheet rotor kit. Keep all other original rotor parts. This revised M replaces the M on original sheet 04: omit that original M if it has not yet been cut. Do not install two M retainers.</p>
<p>Optional alternative: <a href="CUT-M-only.svg">CUT-M-only.svg</a> cuts M alone. It duplicates M already on CUT-01. Do not cut both unless you want a spare.</p>
<div class="note"><b>Import in millimetres at 100%, 1:1, without fit-to-page.</b> Check M measures 144 mm across before running the laser. Red #ff0000 = through cut; blue #0000ff = line engrave. Assign these operations explicitly in your laser software. Stroke widths are display settings, not kerf or laser power. No kerf compensation is baked in. Engrave first, internal openings second, outside outlines last. The SVG canvas boundary is not a cut contour.</div>
<h2>Plywood sheet identification</h2>${sheetMap}
<p>The map labels above are not present in the cutting file. Part centres in CUT-01: M (77,77); D1 (226,77); D2 (375,77); D3 (77,226); C (226,210). Small stars: x325/350/375/400 in two rows, y189 and y220, within the former coupon area. All dimensions in mm.</p>
<table><tr><th>Part</th><th>Nominal geometry</th><th>Assembly role</th></tr>
<tr><td>M</td><td>144 mm OD; 18 mm centre opening; four 3.4 mm holes on a 50 mm square</td><td>Rotates with gold. Circular border only; no engraved star, radial lines or crosses.</td></tr>
<tr><td>C</td><td>24 mm OD; exact nominal ${input.carrierHoleMm.toFixed(2)} mm round hole</td><td>Hidden stationary carrier on W3, separate from M</td></tr>
<tr><td>D1 / D2</td><td>128 / 108 mm tip-to-tip; each has a ${input.hexAcrossFlatsMm} mm across-flats hex opening</td><td>Fixed lower star tiers; their two 3 mm pockets form a 6 mm cavity</td></tr>
<tr><td>D3</td><td>88 mm tip-to-tip, no opening or engraving</td><td>Fixed top star; fully covers the central 24 mm area</td></tr>
<tr><td>MS1-MS8</td><td>Eight-point stars, 8 mm tip-to-tip; same 3 mm birch</td><td>Glue to M at the former cross centres; rotate with gold</td></tr></table>
<h2>Specified openings and cutting safety</h2><p>The carrier hole is <b>${input.carrierHoleMm} mm diameter</b> and both hex pockets are <b>${input.hexAcrossFlatsMm} mm across flats</b>, matching your latest specified dimensions. No extra fit allowance or kerf compensation is added. Cutting coupons and gauge holes have been removed entirely. Nominal dimensions alone do not guarantee a slip fit after cutting, paint or glue; dry-fit the finished parts without forcing the bolt into plywood.</p>
<p>Nominal stock is 3 mm; 1/8 inch is 3.175 mm. Measure it before accepting the stack dimensions. At 3 mm, C + three star tiers total 12 mm; the 6 mm cavity leaves 0.5 mm above the previously assumed 5.5 mm head. A different thickness changes these values.</p>
<p><b>The eight small stars use the same nominal 3 mm birch as the other pieces.</b> At their radius the nominal axial space from M's front to D1 is 10.6 mm. Subtracting the 3 mm accent leaves 7.6 mm before adhesive, tolerances and wobble. This calculated spacing is not a physical free-spin test. Include the adhesive in the final check. The sharp 8 mm accents and 24 mm carrier are small loose parts: use a suitable fine support/hold-down method for your machine and test the delicate tips. No machine power/speed recommendation is provided. Do not run unattended.</p>
<h2>Assembly and placement</h2><p><a href="GLUE-PLACEMENT-reference.svg">Print the M glue-placement reference at 100%</a> to locate the eight small stars. It is not a toolpath. Use its four mounting holes for alignment, not an automatic fit-to-page print.</p>
<img src="appearance-preview.svg" alt="Updated appearance: eight birch stars on rotating M behind the stationary relief, carrier bore 7.7 mm and hex pockets 12.8 mm AF"/>
<ol><li>Dry-fit every part. M remains the rotating gold front bearing retainer with its existing four M3 screws and 18 mm clearance opening. Keep its original bearing/shim arrangement. Do not change M to a hex opening.</li>
<li>Fit C against stationary W3. Glue D1 onto C, then D2 onto D1 with the two hex pockets aligned. The front bolt head bears on C and occupies those pockets. C is a new centre-supported load path; clamp force, plywood compression and ray stiffness are not established.</li>
<li>Retain the original stationary metal sleeves S1/S2/S3. Clamp path: head - C - W3 - metal S3 - gold inner race - metal S2 - blue inner race - metal S1 - W2 - handle - W1 - rear locking nut. CAP1 is not used in this reversed-head alternative. Check axle length, rear nut engagement and free rotation on the actual assembly.</li>
<li>Trial-fit before gluing D3 over the head. No glue or screw connects C or D1/D2/D3 to M or either rotor. Keep glue clear of bolt, bearings and sleeves.</li>
<li>Glue the eight small birch accents onto M at the reference positions. Paint or finish them separately if desired; keep glue-contact surfaces suitable for bonding. After the adhesive cures, rotate both rotors through complete turns and inspect every position for contact with fixed parts. Stop if anything rubs, splits, crushes or loosens.</li></ol>
<p><b>Digital prototype, not a load-rated product.</b> Support the assembly on a bench for servicing, and do not carry the full star by the decorative relief. Existing diagrams illustrate the approved nominal arrangement; they are not cutter files. No physical load, durability or free-spin test has been completed.</p>
<h2>Files and regeneration</h2><p><a href="validation.json">Digital geometry checks</a> | <a href="design-inputs.json">Nominal design inputs</a>. Run <code>node .\\generate-laser-kit.mjs</code> in this folder to regenerate all kit files. This is revision 02 of the front-assembly laser kit. The original full rotor kit and earlier concept packages are not modified; use this revision for the current openings and single-sheet cutting layout.</p></main></html>\n`);
const validation = {
  revision: input.revision, status: 'digital-toolpaths-checked-physical-tests-pending', units: 'mm',
  toolpathsAreActualClosedVectors: true, flattenedPositionsNoTransforms: true, nativeCircularArcs: true,
  kerfCompensationMm: 0, materialThicknessMm: input.plywoodThicknessMm,
  backingCarrierHoleMm: input.carrierHoleMm, hexAcrossFlatsMm: input.hexAcrossFlatsMm,
  medallion: { diameterMm: 144, centreHoleMm: 18, screwSquareMm: 50, screwHoleMm: 3.4,
    engravingPaths: 1, starAndCrossEngravingRemoved: true },
  stationaryRelief: { carrierDiameterMm: 24, starTipDiametersMm: [128, 108, 88],
    thicknessAtNominalMaterialMm: 12, pocketDepthMm: 6, assumedHeadHeightMm: 5.5, crownClearanceMm: .5,
    centreSupportedLargeStarStrengthVerified: false },
  accentMaterial: input.accentMaterial, accentThicknessMm: input.accentThicknessMm,
  accentAdhesiveThicknessMm: input.accentAdhesiveThicknessMm,
  accentTipDiameterMm: 8, accentCount: 8, accentHeightClearanceVerified: false,
  nominalAccentGapBeforeAdhesiveAndTolerancesMm: n(input.nominalAccentHeightSpaceMm - input.accentThicknessMm),
  minimumSampledHoleToOutsideWebMm: n(minimumHoleWeb), minimumSampledPieceSeparationMm: n(minimumPieceGap),
  minimumSheetMarginMm: 5, includesCoupon: false, allPartsOnOnePlywoodSheet: true, pieceCountOnMainSheet: plywood.length,
  cutFiles: files.map(([name, w, h, pieces]) => ({ name, widthMm: w, heightMm: h,
    pieceIds: pieces.map(p => p.id), cutContourCount: pieces.reduce((sum, p) => sum + p.holes.length + 1, 0),
    engravePathCount: pieces.reduce((sum, p) => sum + p.engrave.length, 0),
    sha256: createHash('sha256').update(fs.readFileSync(path.join(out, name))).digest('hex') })),
};
assert.equal(plywood.length, 13);
assert.equal(validation.cutFiles[0].cutContourCount, 21);
assert.equal(validation.cutFiles[1].cutContourCount, 6);
fs.writeFileSync(path.join(out, 'validation.json'), JSON.stringify(validation, null, 2) + '\n');
console.log(JSON.stringify({ status: validation.status, files: validation.cutFiles, minimumPieceSeparationMm: n(minimumPieceGap),
  nominalFit: { carrierHoleMm: input.carrierHoleMm, hexAFMm: input.hexAcrossFlatsMm, medallionHoleMm: 18 },
  includesCoupon: false, smallStarsUseSamePlywood: true }, null, 2));
