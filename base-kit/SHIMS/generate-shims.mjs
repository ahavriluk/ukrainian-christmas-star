import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

export const SHIM_REFERENCE = Object.freeze({
  bearingWidthMm: 6.98,
  bearingOuterDiameterMm: 21.94,
  outerRaceBoundaryDiameterMm: 18.35,
  radialShieldClearanceMm: .1,
  diametralOuterClearanceMm: .14,
  retainerOpeningDiameterMm: 18,
});
const round = value => Number(value.toFixed(6));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => a.map((v, i) => v - b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

export function shimDesign({
  plywoodThicknessMm = 3, bearingWidthMm = SHIM_REFERENCE.bearingWidthMm,
  rimDiameterMm = SHIM_REFERENCE.outerRaceBoundaryDiameterMm,
} = {}) {
  assert(Number.isFinite(plywoodThicknessMm) && plywoodThicknessMm >= 2.8 && plywoodThicknessMm <= 3.3,
    'Plywood thickness must be 2.8 to 3.3 mm; otherwise review the star assembly.');
  assert(Number.isFinite(bearingWidthMm) && bearingWidthMm >= 6.5 && bearingWidthMm <= 7.5,
    'Bearing width must be 6.5 to 7.5 mm; otherwise review the assembly.');
  assert(Number.isFinite(rimDiameterMm) && rimDiameterMm > SHIM_REFERENCE.retainerOpeningDiameterMm,
    'Supply the measured inner boundary of the exposed outer-race rim, not the bearing bore.');
  const outsideDiameterMm = round(SHIM_REFERENCE.bearingOuterDiameterMm - SHIM_REFERENCE.diametralOuterClearanceMm);
  const insideDiameterMm = round(rimDiameterMm + 2 * SHIM_REFERENCE.radialShieldClearanceMm);
  const thicknessMm = round((3 * plywoodThicknessMm - bearingWidthMm) / 2);
  assert(thicknessMm >= .3, 'The bearing pocket leaves insufficient printable shim thickness.');
  assert(outsideDiameterMm - insideDiameterMm >= 1.6,
    'The measured race rim leaves less than 0.8 mm radial support; review rather than print.');
  return {
    revision: 'ORS-PETG-01', material: 'PETG', units: 'mm', quantity: 4,
    plywoodThicknessMm, pocketDepthMm: round(3 * plywoodThicknessMm), bearingWidthMm,
    bearingOuterDiameterMm: SHIM_REFERENCE.bearingOuterDiameterMm,
    outerRaceBoundaryDiameterMm: rimDiameterMm,
    outsideDiameterMm, insideDiameterMm, thicknessMm,
    radialShieldClearanceMm: round((insideDiameterMm - rimDiameterMm) / 2),
    diametralOuterClearanceMm: round(SHIM_REFERENCE.bearingOuterDiameterMm - outsideDiameterMm),
    radialRingWidthMm: round((outsideDiameterMm - insideDiameterMm) / 2),
    retainerOpeningDiameterMm: SHIM_REFERENCE.retainerOpeningDiameterMm,
    retainerSupportWidthMm: round((outsideDiameterMm - Math.max(insideDiameterMm, SHIM_REFERENCE.retainerOpeningDiameterMm)) / 2),
    profileRZMm: [[outsideDiameterMm / 2, 0], [outsideDiameterMm / 2, thicknessMm],
      [insideDiameterMm / 2, thicknessMm], [insideDiameterMm / 2, 0]],
    physicalStatus: 'unprinted-PETG-prototype-contact-thickness-and-creep-checks-pending',
    measurementSource: 'User baseline: plywood 3 mm, bearing width 6.98 mm, outer-race boundary diameter 18.35 mm; bearing OD 21.94 mm from earlier measurement. Current model parameters are recorded above.',
  };
}

export function shimMesh(design, facets = 192) {
  assert(Number.isInteger(facets) && facets >= 96 && facets % 4 === 0);
  const vertices = design.profileRZMm.flatMap(([r, z]) =>
    Array.from({ length: facets }, (_, i) => {
      const angle = 2 * Math.PI * i / facets;
      return [r * Math.cos(angle), r * Math.sin(angle), z];
    }));
  const triangles = [];
  for (let j = 0; j < 4; j++) for (let i = 0; i < facets; i++) {
    const k = (i + 1) % facets, next = (j + 1) % 4;
    const a = j * facets + i, b = next * facets + i;
    const c = next * facets + k, d = j * facets + k;
    triangles.push([a, d, c], [a, c, b]);
  }
  return { vertices, triangles, facets };
}

export function validateShimMesh(mesh, design, toleranceMm = .000002) {
  const edges = new Map(), faces = new Set(), adjacency = mesh.vertices.map(() => new Set());
  let volume = 0;
  for (const triangle of mesh.triangles) {
    assert(triangle.every(i => Number.isInteger(i) && i >= 0 && i < mesh.vertices.length));
    const key = [...triangle].sort((a, b) => a - b).join(',');
    assert(!faces.has(key), 'Duplicate shim triangle.');
    faces.add(key);
    const [a, b, c] = triangle.map(i => mesh.vertices[i]);
    assert(Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-8, 'Degenerate shim triangle.');
    volume += dot(a, cross(b, c)) / 6;
    for (let i = 0; i < 3; i++) {
      const start = triangle[i], end = triangle[(i + 1) % 3];
      const key = [Math.min(start, end), Math.max(start, end)].join(',');
      if (!edges.has(key)) edges.set(key, []);
      edges.get(key).push(start < end ? 1 : -1);
      adjacency[start].add(end); adjacency[end].add(start);
    }
  }
  for (const directions of edges.values()) {
    assert(directions.length === 2 && directions[0] + directions[1] === 0,
      'Every shim mesh edge must join two oppositely oriented triangles.');
  }
  const seen = new Set(), pending = [0];
  while (pending.length) {
    const i = pending.pop();
    if (seen.has(i)) continue;
    seen.add(i);
    pending.push(...[...adjacency[i]].filter(j => !seen.has(j)));
  }
  assert.equal(seen.size, mesh.vertices.length, 'The shim must be one connected solid.');
  assert.equal(mesh.vertices.length - edges.size + mesh.triangles.length, 0,
    'The annular shim must have one through-hole (genus one).');
  const bounds = [0, 1, 2].map(axis =>
    [Math.min(...mesh.vertices.map(v => v[axis])), Math.max(...mesh.vertices.map(v => v[axis]))]);
  for (const axis of [0, 1]) assert(Math.abs(bounds[axis][1] - bounds[axis][0] - design.outsideDiameterMm) <= toleranceMm);
  assert(Math.abs(bounds[2][0]) <= toleranceMm && Math.abs(bounds[2][1] - design.thicknessMm) <= toleranceMm);
  const innerVertices = mesh.vertices.filter(v =>
    Math.abs(Math.hypot(v[0], v[1]) - design.insideDiameterMm / 2) <= toleranceMm);
  assert(innerVertices.length > 0, 'Missing inner bore.');
  for (const v of mesh.vertices) {
    const r = Math.hypot(v[0], v[1]);
    assert(Math.min(Math.abs(r - design.outsideDiameterMm / 2), Math.abs(r - design.insideDiameterMm / 2)) <= toleranceMm,
      'Mesh radius differs from the CAD profile.');
    assert(Math.min(Math.abs(v[2]), Math.abs(v[2] - design.thicknessMm)) <= toleranceMm);
  }
  const minimumBoreRadius = design.insideDiameterMm / 2 * Math.cos(Math.PI / mesh.facets);
  assert(minimumBoreRadius > design.outerRaceBoundaryDiameterMm / 2,
    'Even the faceted bore must clear the measured shield boundary.');
  const analyticVolume = Math.PI / 4 * (design.outsideDiameterMm ** 2 - design.insideDiameterMm ** 2) * design.thicknessMm;
  const expectedVolume = analyticVolume * mesh.facets * Math.sin(2 * Math.PI / mesh.facets) / (2 * Math.PI);
  assert(volume > 0 && Math.abs(volume - expectedVolume) / expectedVolume < .00001,
    'Shim mesh volume differs from the annular CAD solid.');
  return {
    status: 'passed', watertight: true, singleConnectedSolid: true, throughHoles: 1,
    consistentOutwardNormals: true, degenerateTriangles: 0, duplicateTriangles: 0,
    facets: mesh.facets, vertices: mesh.vertices.length, triangles: mesh.triangles.length,
    edges: edges.size, eulerCharacteristic: 0, boundingBoxMm: bounds.map(pair => pair.map(round)),
    signedVolumeMm3: round(volume), analyticVolumeMm3: round(analyticVolume),
    facetedBoreMinimumDiameterMm: round(2 * minimumBoreRadius),
    printOrientation: 'flat annular face on Z=0',
  };
}

export function shimStl(mesh) {
  const buffer = Buffer.alloc(84 + 50 * mesh.triangles.length);
  buffer.write('ORS PETG outer-race shim prototype; mm; print four equal rings', 0, 'ascii');
  buffer.writeUInt32LE(mesh.triangles.length, 80);
  mesh.triangles.forEach((triangle, i) => {
    const points = triangle.map(j => mesh.vertices[j]);
    const normal = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    const length = Math.hypot(...normal);
    [...normal.map(v => v / length), ...points.flat()].forEach((v, j) =>
      buffer.writeFloatLE(v, 84 + 50 * i + 4 * j));
  });
  return buffer;
}

export function readShimStl(buffer, facets = 192) {
  assert(buffer.length >= 84 && buffer.length === 84 + 50 * buffer.readUInt32LE(80), 'Invalid binary STL length.');
  const vertices = [], triangles = [], ids = new Map();
  for (let i = 0; i < buffer.readUInt32LE(80); i++) {
    const triangle = [];
    for (let j = 0; j < 3; j++) {
      const point = [0, 1, 2].map(k => buffer.readFloatLE(84 + 50 * i + 12 + 12 * j + 4 * k));
      const key = point.join(',');
      if (!ids.has(key)) { ids.set(key, vertices.length); vertices.push(point); }
      triangle.push(ids.get(key));
    }
    triangles.push(triangle);
  }
  return { vertices, triangles, facets };
}

function scad(d) {
  return `// ORS-PETG-01. Print four separate identical rings. Units: mm.
// Not a replacement for the stationary metal sleeves or CAP1.
plywood_thickness = ${d.plywoodThicknessMm};
bearing_width = ${d.bearingWidthMm};
pocket_depth = 3 * plywood_thickness; // Replace with measured glued pocket depth if needed.
outer_race_boundary_diameter = ${d.outerRaceBoundaryDiameterMm};
bearing_outside_diameter = ${d.bearingOuterDiameterMm};
radial_shield_clearance = ${SHIM_REFERENCE.radialShieldClearanceMm};
outside_diameter = ${d.outsideDiameterMm};
inside_diameter = outer_race_boundary_diameter + 2 * radial_shield_clearance;
shim_thickness = (pocket_depth - bearing_width) / 2;
$fn = 192;
assert(shim_thickness >= 0.3, "Insufficient printable shim thickness.");
assert(inside_diameter >= outer_race_boundary_diameter + 0.2, "Insufficient shield clearance.");
assert(inside_diameter > 18, "Shim must clear the retainer opening.");
assert(outside_diameter < bearing_outside_diameter, "Shim must slip inside the bearing pocket.");
assert(outside_diameter - inside_diameter >= 1.6, "Insufficient radial ring width.");
rotate_extrude(convexity = 10)
  polygon(points = [[outside_diameter/2, 0], [outside_diameter/2, shim_thickness],
    [inside_diameter/2, shim_thickness], [inside_diameter/2, 0]]);
`;
}

function drawing(d) {
  const od = d.outsideDiameterMm / 2, id = d.insideDiameterMm / 2;
  const dimension = (a, b, y, text) => `<path d="M${a},${y - 6} V${y + 6} M${b},${y - 6} V${y + 6} M${a},${y} H${b}" fill="none" stroke="#37434d"/>
<text x="${(a + b) / 2}" y="${y + 25}" text-anchor="middle" font-size="18">${text}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="260mm" height="160mm" viewBox="0 0 1040 640" role="img" aria-labelledby="shim-title shim-desc">
<title id="shim-title">ORS - printable PETG outer-race shim</title>
<desc id="shim-desc">One flat ring, ${d.outsideDiameterMm} mm OD, ${d.insideDiameterMm} mm ID, ${d.thicknessMm} mm thick. Print four. Both views use uniform 3:1 scale.</desc>
<rect width="1040" height="640" fill="#f7f6f2"/>
<g font-family="Arial,sans-serif" fill="#292721">
<text x="30" y="38" font-size="25" font-weight="bold">ORS-PETG-01 - OUTER-RACE SHIM</text>
<text x="30" y="72" font-size="18">Print FOUR separate identical rings. PETG. Measured-bearing prototype, not a precision metal shim.</text>
<text x="250" y="111" text-anchor="middle" font-size="18" font-weight="bold">FACE VIEW - 3:1</text>
<g transform="translate(250 260) scale(12)" data-shim-scale="12">
<path data-shim-profile="face" fill="#ae6a36" fill-rule="evenodd" stroke="#554c42" stroke-width=".05"
 d="M${od},0 A${od},${od} 0 1 0 ${-od},0 A${od},${od} 0 1 0 ${od},0 Z M${id},0 A${id},${id} 0 1 0 ${-id},0 A${id},${id} 0 1 0 ${id},0 Z"/>
<circle r="${d.outerRaceBoundaryDiameterMm / 2}" fill="none" stroke="#bb3c31" stroke-width=".05" stroke-dasharray=".3 .15" data-shim-boundary-mm="${d.outerRaceBoundaryDiameterMm}"/>
</g>
${dimension(250 - 12 * od, 250 + 12 * od, 418, `Outside diameter ${d.outsideDiameterMm.toFixed(2)} mm`)}
<text x="30" y="485" font-size="18">Opening diameter: ${d.insideDiameterMm.toFixed(2)} mm</text>
<text x="30" y="515" font-size="17" fill="#bb3c31">Red dashed: measured ${d.outerRaceBoundaryDiameterMm.toFixed(2)} mm rim boundary.</text>
<text x="30" y="543" font-size="17">Hole clears this boundary by ${d.radialShieldClearanceMm.toFixed(2)} mm radially.</text>
<text x="630" y="111" text-anchor="middle" font-size="18" font-weight="bold">AXIAL SECTION - 3:1</text>
<g transform="translate(625 260) scale(12)" data-shim-scale="12">
<path data-shim-profile="section" fill="#ae6a36" fill-rule="evenodd" stroke="#554c42" stroke-width=".05"
 d="M0,${-od} H${d.thicknessMm} V${od} H0 Z M0,${-id} H${d.thicknessMm} V${id} H0 Z"/>
</g>
<path d="M${625 + 12 * d.thicknessMm},139 H700" fill="none" stroke="#554c42"/>
<text x="713" y="143" font-size="18">Flat, square faces.</text>
<text x="713" y="175" font-size="17">No countersink or taper.</text>
<text x="713" y="237" font-size="18" font-weight="bold">${d.radialRingWidthMm.toFixed(3)} mm radial ring width</text>
<text x="713" y="270" font-size="17">No contact with shields</text>
<text x="713" y="298" font-size="17">or bearing inner race.</text>
${dimension(625, 625 + 12 * d.thicknessMm, 418, `Thickness ${d.thicknessMm.toFixed(3)} mm`)}
<text x="550" y="485" font-size="18">(${d.pocketDepthMm.toFixed(3)} mm pocket - ${d.bearingWidthMm.toFixed(3)} mm bearing) / 2</text>
<text x="550" y="515" font-size="17">One ring at each bearing face; two bearings total.</text>
<text x="550" y="543" font-size="17">Measure both finished faces; print fit must be checked.</text>
<text x="30" y="590" font-size="17" font-weight="bold">Outer rings rotate with each star. S1, S2 and S3 remain METAL and stationary.</text>
<text x="30" y="620" font-size="15">Reference drawing only, NOT laser toolpaths. Geometry is to scale; displayed/printed page size may vary.</text>
</g></svg>`;
}

function guide(d, svg) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>ORS PETG - printable bearing shims</title><style>
body{max-width:1100px;margin:24px auto;padding:0 20px;background:#f7f6f2;color:#292721;font:17px/1.5 Arial,sans-serif}
a{color:#145d99}svg{width:100%;height:auto}.notice{padding:16px;background:#fff0d3;border-left:5px solid #b37b1b}
table{border-collapse:collapse}td,th{padding:8px 15px;border:1px solid #aaa;text-align:left}code{background:#e9e5dc;padding:2px 5px}
</style></head><body><h1>ORS-PETG-01: outer-race shims</h1>
<p><a href="ORS-shim.scad">Editable OpenSCAD</a> &bull; <a href="ORS-shim.stl">Printable STL: ONE ring</a>
 &bull; <a href="ORS-shim-dimensions.svg">Dimensioned SVG</a> &bull; <a href="shim-validation.json">Geometry checks</a></p>
<div class="notice"><b>Print four separate, identical PETG rings.</b> One on each face of BB1 and GB1.
These outer-race spacers are unprinted prototypes. They are <b>not</b> substitutes for S1/S2/S3 metal sleeves,
M8 washers, the nut, or the TPU CAP1 cover. They must not carry the M8 axle clamp load.</div>
<h2>Dimensions and measurement basis</h2><table><tr><th>Feature</th><th>Dimension</th></tr>
<tr><td>Outside diameter</td><td>${d.outsideDiameterMm.toFixed(2)} mm</td></tr>
<tr><td>Inside diameter</td><td>${d.insideDiameterMm.toFixed(2)} mm</td></tr>
<tr><td>Thickness, EACH face</td><td>${d.thicknessMm.toFixed(3)} mm</td></tr>
<tr><td>Quantity</td><td>4; print the single-ring STL four times</td></tr>
<tr><td>Plywood / three-plane pocket</td><td>${d.plywoodThicknessMm.toFixed(3)} / ${d.pocketDepthMm.toFixed(3)} mm</td></tr>
<tr><td>Measured bearing width</td><td>${d.bearingWidthMm.toFixed(3)} mm</td></tr>
<tr><td>Measured outer-race rim inner boundary</td><td>${d.outerRaceBoundaryDiameterMm.toFixed(2)} mm</td></tr></table>
<p>The rim boundary is the diameter at the transition from the exposed outer steel rim to the shield/seal;
it is not the 8 mm shaft hole. The opening adds ${d.radialShieldClearanceMm.toFixed(2)} mm radial clearance to that measurement.
The outside diameter is ${d.diametralOuterClearanceMm.toFixed(2)} mm smaller than the earlier measured bearing OD of
${d.bearingOuterDiameterMm.toFixed(2)} mm. Nominal 608 designation and the Amazon listing do not verify actual rim contact.</p>
<p>Thickness = (finished pocket depth - measured bearing width) / 2. Here the pocket assumes three uniform
plywood layers and negligible glue lines. The updated ${d.bearingWidthMm.toFixed(2)} mm width replaces the earlier
6.95 mm reference; do not use the earlier 1.025 mm shim value for this bearing.</p>
${svg}
<h2>Printing and matching the pair</h2><ol>
<li>Use PETG, with a broad flat annular face on the bed (STL Z=0). No supports are intended.
A 0.4 mm nozzle and 0.10 mm regular layers are a starting point; use your filament/printer settings.
Make the narrow ring fully solid using perimeters/solid infill, and use the same settings for all four.</li>
<li>Check the slicer’s actual final height. A model thickness of ${d.thicknessMm.toFixed(3)} mm is NOT proof of printed thickness.
For the default 1.010 mm ring, a 0.210 mm first layer plus eight 0.100 mm layers totals 1.010 mm.
Use this only if your slicer and printer support it; otherwise calibrate the print and measure, rather than blindly rounding.
Do not scale the entire STL to change only its thickness.</li>
<li>Print one ring first. Check both faces are flat and free from seam blobs, stringing and elephant foot.
The <b>actual opening must clear the measured shield boundary with margin</b> (target ID ${d.insideDiameterMm.toFixed(2)} mm);
the OD must slip into the pocket. Use calibrated hole/elephant-foot compensation if needed.
The 0.10 mm CAD radial margin is not a guarantee of FDM accuracy.</li>
<li>Measure thickness at several points with a micrometer or suitable caliper.
Print four only after the first ring fits. Match each front/rear pair in thickness.
Do not force or bend the plywood retainers to compensate for a thick print.
If adjustment is needed, keep both ring faces flat; avoid uneven hand-sanding.</li></ol>
<h2>Install and verify before cutting all rays</h2><ol>
<li>Measure both bearing faces: the supplied rim boundary must apply to both bearings and both sides.
Test each ring directly against the outer steel rim. It must sit flat, with a visible gap to the shield,
not on a shield lip, outer-edge chamfer, or the inner race. Check the actual flat rim supports the ring.</li>
<li>From the open rear of each core: front ring, bearing, rear ring, then removable BT1/GT1.
The PETG rings rotate with that bearing outer race and star. Their faces space the outer race against the retainers.</li>
<li>Finish the separate metal sleeve/inner-race clamp stack. Never replace those sleeves with PETG.
Rotate each star independently with the other held still. There must be no shield rub, binding or wobble.
Do not tighten the axle nut to hide a poor fit or preload the bearings.</li>
<li>Recheck after use and temperature changes. PETG can deform/creep; strength, wear, heat resistance and long-term
retention are not validated. Stop if the rings deform, loosen or bind. Use machined metal shims if stable fit cannot be maintained.</li></ol>
<h2>Edit or regenerate</h2><p>Edit the measured parameters in <a href="ORS-shim.scad">OpenSCAD</a>, render (F6),
then export STL. Node regeneration is also self-contained: <code>node .\\generate-shims.mjs</code>.
Options: <code>--plywood-thickness=3</code>, <code>--bearing-width=6.98</code>, <code>--rim-diameter=18.35</code>.
Regeneration rewrites the generated CAD, guide and checks; save custom SCAD edits under another filename first.</p>
<p>The digital checks confirm one closed annular solid, dimensions and geometric clearances, not physical printed fit.
<a href="../START-HERE.html#bearing-fit">Assembly guide (full-star bundle only)</a>.</p></body></html>`;
}

export function generateShims({ outDir, ...parameters }) {
  const design = shimDesign(parameters), mesh = shimMesh(design);
  const checks = validateShimMesh(mesh, design);
  const binary = shimStl(mesh);
  const serializedChecks = validateShimMesh(readShimStl(binary), design);
  assert(Math.abs(design.bearingWidthMm + 2 * design.thicknessMm - design.pocketDepthMm) < .000002);
  const svg = drawing(design);
  const validation = { design, mesh: checks, serializedStl: serializedChecks,
    checks: ['one connected watertight annulus, one through-hole', 'outward-oriented nondegenerate unique triangles',
      'exact model thickness and diameters', 'serialized STL revalidated',
      'faceted bore clears measured rim boundary', 'both equal shims and bearing fill the three-layer pocket',
      'retainer supports the narrow outer shim ring; metal inner-race sleeves remain separate'],
    caveat: 'User measurements and digital geometry only; printed accuracy, actual contact, wear, creep and free rotation remain untested.' };
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'ORS-shim.scad'), scad(design));
  fs.writeFileSync(path.join(outDir, 'ORS-shim.stl'), binary);
  fs.writeFileSync(path.join(outDir, 'ORS-shim-dimensions.svg'), svg);
  fs.writeFileSync(path.join(outDir, 'START-HERE.html'), guide(design, svg));
  fs.writeFileSync(path.join(outDir, 'shim-validation.json'), JSON.stringify(validation, null, 2) + '\n');
  const source = fileURLToPath(import.meta.url), destination = path.join(outDir, 'generate-shims.mjs');
  if (path.resolve(source) !== path.resolve(destination)) fs.copyFileSync(source, destination);
  return { ...design, meshStatus: checks.status, stlStatus: serializedChecks.status,
    cadFile: 'SHIMS/ORS-shim.scad', printFile: 'SHIMS/ORS-shim.stl', guideFile: 'SHIMS/START-HERE.html' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const options = new Map(process.argv.slice(2).map(arg => {
    assert(/^--(plywood-thickness|bearing-width|rim-diameter)=.+$/.test(arg), `Unknown shim parameter: ${arg}`);
    const [key, value] = arg.slice(2).split('=');
    return [key, Number(value)];
  }));
  const folder = path.dirname(fileURLToPath(import.meta.url));
  const savedPath = path.join(folder, 'shim-validation.json');
  const saved = fs.existsSync(savedPath) ? JSON.parse(fs.readFileSync(savedPath, 'utf8')).design : {};
  const parameters = {
    plywoodThicknessMm: options.get('plywood-thickness') ?? saved.plywoodThicknessMm ?? 3,
    bearingWidthMm: options.get('bearing-width') ?? saved.bearingWidthMm ?? SHIM_REFERENCE.bearingWidthMm,
    rimDiameterMm: options.get('rim-diameter') ?? saved.outerRaceBoundaryDiameterMm ?? SHIM_REFERENCE.outerRaceBoundaryDiameterMm,
  };
  console.log(JSON.stringify(generateShims({ outDir: folder, ...parameters }), null, 2));
}
