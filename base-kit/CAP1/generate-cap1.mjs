import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const round = value => Number(value.toFixed(6));
const polygonPath = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${round(x)},${round(y)}`).join(' ') + ' Z';

export function cap1Design(mount) {
  const [rear, front] = mount.coverRangeZMm;
  const length = round(front - rear);
  const outsideRadius = mount.coverOdMm / 2;
  const cavityRadius = mount.coverNominalCavityIdMm / 2;
  const washerRear = round(mount.frontWasherRangeZMm[0] - rear);
  const washerFront = round(mount.frontWasherRangeZMm[1] - rear);
  const lipRadius = (mount.washerOdMm - .8) / 2;
  const boltTip = round(mount.axleRangeZMm[1] - rear);
  const nutCornerRadius = 13 / Math.sqrt(3);
  assert(length > 6 && outsideRadius - cavityRadius >= 2, 'CAP1 needs at least 2 mm walls.');
  assert.equal(round(washerRear), .6, 'CAP1 lip assumes the cover starts 0.6 mm behind W3.');
  assert(lipRadius > 6 + 1, 'The retention lip must clear the maximum 12 mm S3 sleeve.');
  assert(cavityRadius > mount.washerOdMm / 2 && cavityRadius > nutCornerRadius,
    'CAP1 cavity must clear W3 and the nut corners.');
  assert(length - 2 - boltTip >= 1.49, 'CAP1 must leave at least 1.49 mm nominal bolt-tip clearance.');
  const profile = [
    [outsideRadius - 1, 0], [outsideRadius, 1], [outsideRadius, length - 2],
    [outsideRadius - 2, length], [0, length], [0, length - 2],
    [cavityRadius, length - 2], [cavityRadius, washerRear],
    [lipRadius, .5], [lipRadius, .35], [cavityRadius, 0],
  ];
  return {
    revision: 'CAP1-TPU-01', material: 'TPU 95A', units: 'mm',
    lengthMm: length, outsideDiameterMm: round(2 * outsideRadius),
    cavityDiameterMm: round(2 * cavityRadius), throatDiameterMm: round(2 * lipRadius),
    sideWallMm: round(outsideRadius - cavityRadius), frontWallMm: 2,
    washerRearLocalZMm: washerRear, washerFrontLocalZMm: washerFront,
    washerDiameterMm: mount.washerOdMm, washerThicknessMm: mount.washerThicknessMm,
    nutAcrossFlatsMm: 13, nutHeightMm: mount.nutHeightMm,
    nutCornerDiameterMm: round(2 * nutCornerRadius),
    nutRadialClearanceMm: round(cavityRadius - nutCornerRadius),
    washerRadialClearanceMm: round(cavityRadius - mount.washerOdMm / 2),
    sleeveRadialClearanceMm: round(lipRadius - 6),
    boltTipLocalZMm: boltTip, boltTipClearanceMm: round(length - 2 - boltTip),
    minimumRadialClearanceToNutMm: round(cavityRadius - nutCornerRadius),
    lipRadialEngagementMm: round(mount.washerOdMm / 2 - lipRadius),
    throatStretchToPassWasherPercent: round((mount.washerOdMm / (2 * lipRadius) - 1) * 100),
    capRearAssemblyZMm: rear, capFrontAssemblyZMm: front,
    capRearToRotatingHardwareMm: round(rear - (mount.frontWasherRangeZMm[0] - 3)),
    profileRZMm: profile.map(point => point.map(round)),
    physicalStatus: 'unprinted-prototype-fit-and-retention-pending',
  };
}

function signedArea(profile) {
  return profile.reduce((sum, a, i) => {
    const b = profile[(i + 1) % profile.length];
    return sum + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
}

export function cap1Mesh(design, facets = 192) {
  assert(Number.isInteger(facets) && facets >= 96 && facets % 4 === 0);
  const vertices = [], triangles = [], rings = [];
  const profile = design.profileRZMm;
  assert(signedArea(profile) > 0, 'CAP1 profile must be counter-clockwise.');
  for (const [radius, z] of profile) {
    const ring = [];
    for (let i = 0; i < (radius === 0 ? 1 : facets); i++) {
      const a = 2 * Math.PI * i / facets;
      ring.push(vertices.length);
      vertices.push([radius * Math.cos(a), -radius * Math.sin(a), design.lengthMm - z]);
    }
    rings.push(ring);
  }
  for (let j = 0; j < rings.length; j++) {
    const a = rings[j], b = rings[(j + 1) % rings.length];
    if (a.length === 1 && b.length === 1) continue;
    for (let i = 0; i < facets; i++) {
      const k = (i + 1) % facets;
      if (a.length === 1) triangles.push([a[0], b[i], b[k]]);
      else if (b.length === 1) triangles.push([a[i], b[0], a[k]]);
      else triangles.push([a[i], b[i], b[k]], [a[i], b[k], a[k]]);
    }
  }
  return { vertices, triangles: triangles.map(([a, b, c]) => [a, c, b]), facets };
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => a.map((value, i) => value - b[i]);
const dot = (a, b) => a.reduce((sum, value, i) => sum + value * b[i], 0);

export function validateCap1Mesh(mesh, design, dimensionalToleranceMm = 1e-6) {
  const edges = new Map(), faces = new Set(), adjacency = mesh.vertices.map(() => new Set());
  let volume = 0;
  for (const face of mesh.triangles) {
    const key = [...face].sort((a, b) => a - b).join(',');
    assert(!faces.has(key), 'Duplicate CAP1 triangle.');
    faces.add(key);
    const [a, b, c] = face.map(i => mesh.vertices[i]);
    assert(Math.hypot(...cross(sub(b, a), sub(c, a))) > 1e-8, 'Degenerate CAP1 triangle.');
    volume += dot(a, cross(b, c)) / 6;
    for (let i = 0; i < 3; i++) {
      const start = face[i], end = face[(i + 1) % 3];
      const edgeKey = [Math.min(start, end), Math.max(start, end)].join(',');
      if (!edges.has(edgeKey)) edges.set(edgeKey, []);
      edges.get(edgeKey).push(start < end ? 1 : -1);
      adjacency[start].add(end); adjacency[end].add(start);
    }
  }
  for (const directions of edges.values()) {
    assert(directions.length === 2 && directions[0] + directions[1] === 0,
      'CAP1 must have exactly two oppositely oriented triangles at each edge.');
  }
  const seen = new Set(), pending = [0];
  while (pending.length) {
    const vertex = pending.pop();
    if (seen.has(vertex)) continue;
    seen.add(vertex);
    pending.push(...[...adjacency[vertex]].filter(v => !seen.has(v)));
  }
  assert.equal(seen.size, mesh.vertices.length, 'CAP1 must be a single connected solid.');
  const bounds = [0, 1, 2].map(axis => [
    Math.min(...mesh.vertices.map(v => v[axis])), Math.max(...mesh.vertices.map(v => v[axis])),
  ]);
  for (const axis of [0, 1]) assert(Math.abs(bounds[axis][1] - bounds[axis][0] - design.outsideDiameterMm) < dimensionalToleranceMm);
  assert(Math.abs(bounds[2][0]) < dimensionalToleranceMm && Math.abs(bounds[2][1] - design.lengthMm) < dimensionalToleranceMm);
  const analyticVolume = Math.PI / 3 * design.profileRZMm.reduce((sum, [r, z], i, points) => {
    const [s, w] = points[(i + 1) % points.length];
    return sum + (r + s) * (r * w - s * z);
  }, 0);
  const expectedMeshVolume = analyticVolume * mesh.facets * Math.sin(2 * Math.PI / mesh.facets) / (2 * Math.PI);
  assert(volume > 0 && Math.abs(volume - expectedMeshVolume) / expectedMeshVolume < 1e-5,
    'CAP1 volume disagrees with its revolved CAD profile.');
  assert.equal(mesh.vertices.length - edges.size + mesh.triangles.length, 2, 'CAP1 solid must have genus zero.');
  return {
    status: 'passed', watertight: true, singleConnectedSolid: true, consistentOutwardNormals: true,
    degenerateTriangles: 0, duplicateTriangles: 0, facets: mesh.facets,
    vertices: mesh.vertices.length, triangles: mesh.triangles.length, edges: edges.size,
    boundingBoxMm: bounds.map(pair => pair.map(round)), signedVolumeMm3: round(volume),
    analyticVolumeMm3: round(analyticVolume), chordErrorMm: round(design.outsideDiameterMm / 2 * (1 - Math.cos(Math.PI / mesh.facets))),
    printOrientation: 'closed flat front on Z=0; open rear facing up',
  };
}

function stlBuffer(mesh) {
  const buffer = Buffer.alloc(84 + mesh.triangles.length * 50);
  buffer.write('CAP1 TPU 95A prototype; millimetres; closed front on bed', 0, 'ascii');
  buffer.writeUInt32LE(mesh.triangles.length, 80);
  for (let i = 0; i < mesh.triangles.length; i++) {
    const points = mesh.triangles[i].map(index => mesh.vertices[index]);
    const normal = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    const length = Math.hypot(...normal);
    const values = [...normal.map(value => value / length), ...points.flat()];
    values.forEach((value, j) => buffer.writeFloatLE(value, 84 + i * 50 + j * 4));
  }
  return buffer;
}

function scad(design) {
  return `// CAP1 TPU 95A prototype: dimensions in millimetres.
// Retains on W3's OUTSIDE rim only. Never put plastic in the clamp stack.
// After edits, test the washer fit and repeat rotor-clearance checks.
cap_length = ${design.lengthMm};
outside_diameter = ${design.outsideDiameterMm};
cavity_diameter = ${design.cavityDiameterMm};
throat_diameter = ${design.throatDiameterMm};
front_wall = 2;
washer_rear_offset = 0.6;
print_orientation = true;
$fn = 192;

outer_r = outside_diameter / 2;
cavity_r = cavity_diameter / 2;
throat_r = throat_diameter / 2;
assert(outer_r - cavity_r >= 2, "Keep at least 2 mm cylindrical wall.");
assert(throat_r > 7 && throat_r < 8, "Lip must clear S3 and retain the nominal 16 mm washer.");
assert(cavity_r > 8 && cavity_r > 13 / sqrt(3), "Cavity must clear the washer and nut corners.");
assert(cap_length - front_wall >= ${design.boltTipLocalZMm} + 1.49, "Insufficient nominal bolt-tip clearance.");
assert(washer_rear_offset == 0.6, "Changing the installed rear offset needs a new assembly-clearance check.");
profile_rz = [
    [outer_r - 1, 0], [outer_r, 1], [outer_r, cap_length - 2],
    [outer_r - 2, cap_length], [0, cap_length], [0, cap_length - front_wall],
    [cavity_r, cap_length - front_wall], [cavity_r, washer_rear_offset],
    [throat_r, 0.5], [throat_r, 0.35], [cavity_r, 0]
];

module cap1() {
    rotate_extrude(convexity = 10)
        polygon(points = profile_rz);
}

if (print_orientation)
    translate([0, 0, cap_length])
        rotate([180, 0, 0]) cap1();
else
    cap1();
`;
}

function drawing(design, mount) {
  const point = ([r, z], sign) => [35 + z, 26 + sign * r];
  const shell = [1, -1].map(sign => polygonPath(design.profileRZMm.map(p => point(p, sign)))).join(' ');
  const rectangle = (a, b, radius, bore, fill) => {
    const outer = polygonPath([[35 + a, 26 - radius], [35 + b, 26 - radius], [35 + b, 26 + radius], [35 + a, 26 + radius]]);
    const inner = bore ? polygonPath([[35 + a, 26 - bore / 2], [35 + b, 26 - bore / 2], [35 + b, 26 + bore / 2], [35 + a, 26 + bore / 2]]) : '';
    return `<path d="${outer} ${inner}" fill="${fill}" fill-rule="evenodd" stroke="#4b5055" stroke-width=".04"/>`;
  };
  const nutStart = design.washerFrontLocalZMm;
  const sleeve = rectangle(-4, design.washerRearLocalZMm, 6, 8.2, '#76519a');
  const washer = rectangle(design.washerRearLocalZMm, nutStart, mount.washerOdMm / 2, mount.washerIdMm, '#89939c');
  const nut = rectangle(nutStart, nutStart + mount.nutHeightMm, 6.5, 8, '#89939c');
  const bolt = rectangle(-4, design.boltTipLocalZMm, 4, 0, '#454b50');
  const leader = (x, y, targetX, targetY) => `<path d="M${x},${y} H${targetX} V${targetY}" fill="none" stroke="#4b5055" stroke-width=".12"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 297 210">
<title>CAP1 TPU 95A washer-retained prototype; dimensioned section at 4:1</title>
<rect width="297" height="210" fill="#f7f6f2"/>
<g font-family="Arial,sans-serif" fill="#292721">
<text x="12" y="8" font-size="6" font-weight="bold">CAP1 - TPU 95A SNAP-OVER-WASHER PROTOTYPE</text>
<text x="12" y="17" font-size="4">Nominal IR4 hardware | dimensions in mm | not a laser-cutting file</text>
<g transform="translate(-78 -40) scale(4)" data-view-scale="4" id="cap1-section">
${sleeve}${washer}${nut}${bolt}
<path d="${shell}" fill="#145d99" fill-rule="nonzero" stroke="#273748" stroke-width=".06" data-cap-profile="true"/>
</g>
<text x="39" y="111" font-size="4">REAR / OPEN</text>
<text x="111" y="111" font-size="4">FRONT / CLOSED</text>
<text x="12" y="36" font-size="4" fill="#76519a">S3 sleeve (stationary)</text>${leader(55, 35, 57, 44)}
<text x="169" y="39" font-size="4">Blue = flexible TPU cover</text>${leader(166, 38, 123, 28)}
<text x="169" y="50" font-size="4">N1 = steel locking nut</text>${leader(166, 49, 76, 44)}
<text x="169" y="61" font-size="4">W3 = 16 x 1.6 mm washer</text>${leader(166, 60, 65.8, 33)}
<text x="169" y="72" font-size="4">M8 bolt tip: ${design.boltTipClearanceMm} mm clear</text>${leader(166, 71, 127, 64)}
<text x="169" y="83" font-size="4">Cavity: ${design.cavityDiameterMm} mm diameter</text>
<text x="169" y="94" font-size="4">Throat: ${design.throatDiameterMm} mm diameter</text>
<path d="M62,119 H${round(62 + 4 * design.lengthMm)} M62,115 V123 M${round(62 + 4 * design.lengthMm)},115 V123" fill="none" stroke="#4b5055" stroke-width=".3"/>
<text x="99" y="130" text-anchor="middle" font-size="4">${design.lengthMm} mm overall</text>
<text x="169" y="108" font-size="4">Outside diameter: ${design.outsideDiameterMm} mm</text>
<text x="169" y="119" font-size="4">Front / cylindrical wall: 2 mm</text>
<path d="M62,140 H102 M62,138 V142 M102,138 V142" stroke="#4b5055" stroke-width=".3"/>
<text x="62" y="149" font-size="4">10 mm scale bar | section 4:1 at 100% print</text>
<path d="M12,157 H285" stroke="#b8b4aa" stroke-width=".3"/>
<text x="12" y="166" font-size="4">Retention: the 15.2 mm flexible throat stretches over W3, then sits BEHIND its outside rim.</text>
<text x="12" y="176" font-size="4">Lip engagement: ${design.lipRadialEngagementMm} mm radial. S3 clearance: ${design.sleeveRadialClearanceMm} mm radial at 12 mm OD.</text>
<text x="12" y="186" font-size="4">TPU ONLY. Metal carries all clamp load. Remove by peeling the rim, not twisting the nut.</text>
<text x="12" y="196" font-size="4">Nominal fit checked digitally; print and test retention, creep and rotor clearance before use.</text>
</g></svg>`;
}

function guide(design, drawingSvg, mesh) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>CAP1 TPU 95A CAD and printing guide</title>
<style>body{font:16px/1.6 system-ui,sans-serif;background:#f3efe7;color:#23303b;margin:0}main{max-width:1050px;margin:auto;padding:25px}a{color:#145d99}.notice{padding:15px;background:#fff0cc;border-left:5px solid #c18b1b}svg{width:100%;height:auto}canvas{width:100%;height:auto;background:#fff;border:1px solid #b8b4aa}table{border-collapse:collapse;width:100%}td,th{border:1px solid #b8b4aa;padding:8px;text-align:left}code{background:#e9e3da;padding:2px 4px}label{display:block}</style>
</head><body><main><h1>CAP1 - flexible TPU 95A cover</h1>
<p><a href="CAP1.scad">Editable OpenSCAD CAD</a> | <a href="CAP1.stl">Printable STL</a> |
<a href="CAP1-dimensions.svg">Dimensioned SVG</a> | <a href="cap1-validation.json">Geometry checks</a> |
<a href="../START-HERE.html">Full star assembly guide</a> (full-star bundle only)</p>
<div class="notice"><b>Prototype, not a tested fit.</b> Use TPU 95A, not PLA or rigid PETG with this retention lip.
The cap is decorative and removable. It carries NO clamp load and does not secure the axle.
The steel nut stays accessible when the cap is removed.</div>
<h2>Interactive CAD mesh preview</h2>
<canvas id="cap-preview" width="1000" height="420" aria-label="Rotatable view of the actual CAP1 STL mesh"></canvas>
<label>Rotate preview <input id="cap-angle" type="range" min="0" max="360" value="25"></label>
<p>The preview uses the actual generated mesh. The open rear faces up in the STL; the closed flat front is already on the print bed.</p>
${drawingSvg}
<h2>Nominal fit</h2><table><tr><th>Feature</th><th>mm</th></tr>
<tr><td>Outside diameter / overall length</td><td>${design.outsideDiameterMm} / ${design.lengthMm}</td></tr>
<tr><td>Cavity / retention throat diameters</td><td>${design.cavityDiameterMm} / ${design.throatDiameterMm}</td></tr>
<tr><td>Front wall / cylindrical wall</td><td>2 / 2</td></tr>
<tr><td>W3 washer diameter / thickness</td><td>${design.washerDiameterMm} / ${design.washerThicknessMm}</td></tr>
<tr><td>N1 nut across flats / total height</td><td>13 / ${design.nutHeightMm}</td></tr>
<tr><td>Nut-corner / bolt-tip clearance</td><td>${design.nutRadialClearanceMm} radial / ${design.boltTipClearanceMm} axial</td></tr>
<tr><td>Retention overlap / maximum S3 clearance</td><td>${design.lipRadialEngagementMm} radial / ${design.sleeveRadialClearanceMm} radial</td></tr>
</table>
<p>The throat requires about <b>${round(design.throatStretchToPassWasherPercent)}% diameter expansion</b> to pass the nominal washer.
That is a geometric expansion, not a verified stress/strain rating or proof of print strength.
The lip spans local axial 0.35-0.6 mm; it catches behind W3 at local 0.6 mm.
The cap cavity clears the nut rather than gripping it, so removal need not turn N1.
In the assembled star, CAP1 spans z=${design.capRearAssemblyZMm}-${design.capFrontAssemblyZMm} mm.
Its nominal rear face is ${design.capRearToRotatingHardwareMm} mm ahead of the permitted front rotating-fastener envelope.</p>
<h2>Print one prototype first</h2><ol>
<li>Import <b>CAP1.stl at 100%, in millimetres</b>. Check ${design.outsideDiameterMm} mm x ${design.outsideDiameterMm} mm x ${design.lengthMm} mm bounds.</li>
<li>The closed flat front is on Z=0; leave the open rear facing up. Suggested starting point: 0.4 mm nozzle, 0.15 mm layers,
4-5 perimeters and enough bottom layers for the 2 mm front. Use your printer/filament maker's TPU temperature, speed and retraction settings.</li>
<li>The short internal lip has a 0.7 mm radial ramp near the open end. Try without supports; inspect the lip for sagging.
If it cannot print cleanly, adjust slicer settings or revise the lip, not force a malformed part onto the axle.</li>
<li>Test on a spare matching washer and nut first. No cracks, split layers, excessive force or loose retention.
Check after repeated removal and after storage for TPU creep. Actual hardware and print shrinkage govern fit.</li>
</ol>
<h2>Install / remove</h2><ol>
<li>First secure the metal assembly: <b>GB1 inner race - S3 - W3 - N1</b>. Repeat both independent-rotation checks.</li>
<li>Push CAP1 straight over the nut and exposed thread until its flexible lip seats behind the <b>outside edge of W3</b>.
Plastic must never lie between W3 and S3 or between W3 and N1. Do not push it rearward into the rotating star.</li>
<li>Verify the closed end does not bottom on the bolt, and the cap does not rub either rotor through a full turn.
Pull gently to check retention. If it falls off, binds or shifts the metal stack, stop and revise fit.</li>
<li>Remove by gently peeling the TPU rim outward from one side of W3 and pulling forward; <b>do not twist the cap to unscrew N1</b>.
No pliers, adhesive or permanent fastener is required.</li>
</ol>
<h2>Regenerate / edit</h2>
<p>The CAD is a revolved radial/axial polygon, not an STL-only approximation.
Open <b>CAP1.scad</b> in OpenSCAD and render before export.
Set <code>print_orientation=false</code> for the assembly orientation (open rear at local Z=0).
Keep <code>print_orientation=true</code> when exporting for the print bed.</p>
<p>The editable profile and STL come from the same source. Change the measured hardware/stack first in the main star generator,
then regenerate the full design. To rebuild this cap-only bundle from its saved assembly reference,
run <code>node .\\generate-cap1.mjs</code> from inside the CAP1 folder.
The generator intentionally rejects an incompatible envelope. Manually edited SCAD is not automatically reflected in the assembly SVG or validation report.</p>
<p>Mesh checks establish one closed solid, dimensions and nominal geometric clearances only. No physical printing,
retention-force, material-strength or service-life test has been performed.</p>
</main><script>
const vertices=${JSON.stringify(mesh.vertices.map(v => v.map(round)))};
const triangles=${JSON.stringify(mesh.triangles)};
const canvas=document.getElementById('cap-preview'),ctx=canvas.getContext('2d');
function draw(){
  const yaw=Number(document.getElementById('cap-angle').value)*Math.PI/180,tilt=.65,scale=13;
  const points=vertices.map(([x,y,z])=>{z-=${design.lengthMm}/2;const a=x*Math.cos(yaw)+y*Math.sin(yaw),b=-x*Math.sin(yaw)+y*Math.cos(yaw);
    return [500+a*scale,210-(z*Math.cos(tilt)-b*Math.sin(tilt))*scale,b*Math.cos(tilt)+z*Math.sin(tilt)];});
  ctx.clearRect(0,0,1000,420);
  const faces=triangles.map(t=>({t,depth:t.reduce((s,i)=>s+points[i][2],0)/3})).sort((a,b)=>a.depth-b.depth);
  for(const {t} of faces){const p=t.map(i=>points[i]);const normal=(p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[1][1]-p[0][1])*(p[2][0]-p[0][0]);
    ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);ctx.lineTo(p[1][0],p[1][1]);ctx.lineTo(p[2][0],p[2][1]);ctx.closePath();
    ctx.fillStyle=normal>0?'#2179ad':'#123b59';ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.3;ctx.fill();ctx.stroke();}
}
document.getElementById('cap-angle').addEventListener('input',draw);draw();
</script></body></html>`;
}

export function generateCap1({ outDir, report }) {
  const design = cap1Design(report.handleMount);
  assert(Math.abs(design.capRearAssemblyZMm - report.mechanism.goldEnvelopeZMm[1] - 2.4) < 1e-4,
    'CAP1 needs its nominal 2.4 mm rear clearance to the rotating hardware envelope.');
  const mesh = cap1Mesh(design);
  const checks = validateCap1Mesh(mesh, design);
  const binary = stlBuffer(mesh);
  const decodedVertices = [], decodedFaces = [];
  const vertexIds = new Map();
  for (let i = 0; i < binary.readUInt32LE(80); i++) {
    const face = [];
    for (let j = 0; j < 3; j++) {
      const point = [0, 1, 2].map(k => binary.readFloatLE(84 + i * 50 + 12 + j * 12 + k * 4));
      const key = point.join(',');
      if (!vertexIds.has(key)) { vertexIds.set(key, decodedVertices.length); decodedVertices.push(point); }
      face.push(vertexIds.get(key));
    }
    decodedFaces.push(face);
  }
  const serializedChecks = validateCap1Mesh({ vertices: decodedVertices, triangles: decodedFaces, facets: mesh.facets }, design);
  const svg = drawing(design, report.handleMount);
  const validation = { design, mesh: checks, serializedStl: serializedChecks,
    assemblyReference: { handleMount: report.handleMount, mechanism: { goldEnvelopeZMm: report.mechanism.goldEnvelopeZMm } },
    checks: ['single watertight outward-oriented solid', 'exact model bounds', 'serialized STL revalidated',
      'CAD profile and mesh share the same revolved section', 'nominal nut corners and bolt tip clear cavity',
      'retention lip clears maximum S3 sleeve', 'cap rear clears rotating hardware',
      'nominal flexible throat engages only the outer washer rim'],
    caveat: 'Nominal geometry only. TPU fit, lip strength, removal, retention and creep remain untested.' };
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'CAP1.scad'), scad(design));
  fs.writeFileSync(path.join(outDir, 'CAP1.stl'), binary);
  fs.writeFileSync(path.join(outDir, 'CAP1-dimensions.svg'), svg);
  fs.writeFileSync(path.join(outDir, 'START-HERE.html'), guide(design, svg, mesh));
  fs.writeFileSync(path.join(outDir, 'cap1-validation.json'), JSON.stringify(validation, null, 2) + '\n');
  const sourcePath = fileURLToPath(import.meta.url), destination = path.join(outDir, 'generate-cap1.mjs');
  if (path.resolve(destination) !== path.resolve(sourcePath)) fs.copyFileSync(sourcePath, destination);
  return { ...design, meshStatus: checks.status, stlStatus: serializedChecks.status,
    cadFile: 'CAP1/CAP1.scad', printFile: 'CAP1/CAP1.stl', guideFile: 'CAP1/START-HERE.html' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const folder = path.dirname(fileURLToPath(import.meta.url));
  const saved = JSON.parse(fs.readFileSync(path.join(folder, 'cap1-validation.json'), 'utf8'));
  const result = generateCap1({ outDir: folder, report: saved.assemblyReference });
  console.log(JSON.stringify({ revision: result.revision, meshStatus: result.meshStatus,
    stlStatus: result.stlStatus, physicalStatus: result.physicalStatus,
    diameterMm: result.outsideDiameterMm, lengthMm: result.lengthMm }, null, 2));
}
