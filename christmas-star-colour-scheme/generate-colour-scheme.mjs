import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const out = path.dirname(fileURLToPath(import.meta.url));
const root = path.dirname(out);
const originalPath = path.join(root, 'base-kit', 'assembly-preview.svg');
const kit = path.join(root, 'bethlehem-star-laser-kit');
const files = [originalPath, ...fs.readdirSync(kit).map(name => path.join(kit, name))];
const hashes = () => files.map(file => createHash('sha256').update(fs.readFileSync(file)).digest('hex'));
const before = hashes();
const original = fs.readFileSync(originalPath, 'utf8');
const input = JSON.parse(fs.readFileSync(path.join(kit, 'design-inputs.json'), 'utf8'));
const report = JSON.parse(fs.readFileSync(path.join(root, 'base-kit', 'validation.json'), 'utf8'));
assert.equal(input.revision, 'BETHLEHEM-M-APPLIQUE-LASER-02');
const palette = { deep: '#12375C', gold: '#D4AF37', baby: '#A9D6ED' };
const n = v => Number(v.toFixed(5));
const polar = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const polygon = points => points.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join(' ') + ' Z';
const starPoints = (outer, inner) => Array.from({ length: 16 }, (_, i) =>
  polar(i % 2 ? inner : outer, -Math.PI / 2 + i * Math.PI / 8));
const star = (outer, inner) => polygon(starPoints(outer, inner));
const circle = (r, x = 0, y = 0) => `M${x + r} ${y} A${r} ${r} 0 0 1 ${x} ${y + r} A${r} ${r} 0 0 1 ${x - r} ${y} A${r} ${r} 0 0 1 ${x} ${y - r} A${r} ${r} 0 0 1 ${x + r} ${y} Z`;
const screws = [[-25, -25], [-25, 25], [25, -25], [25, 25]];
const mFace = [circle(input.medallionDiameterMm / 2), circle(input.medallionCentreHoleMm / 2),
  ...screws.map(([x, y]) => circle(input.screwHoleMm / 2, x, y))].join(' ');
const borderWidthMm = 3;
const borderChecks = [];
function goldFaceBorder(d, id) {
  const loops = d.match(/M[^M]+/g);
  assert(loops?.length, `Missing contours: ${id}`);
  borderChecks.push({ id, borderWidthMm, outlinedContours: 1, internalContoursExcluded: loops.length - 1 });
  // Clip a double-width stroke to the part so the full border lies inside its outer edge.
  return `<g data-gold-face-border="${id}" data-border-mm="${borderWidthMm}"><defs><clipPath id="face-border-${id}" clipPathUnits="userSpaceOnUse"><path d="${d}" clip-rule="evenodd"/></clipPath></defs><path d="${loops[0]}" fill="none" stroke="${palette.gold}" stroke-width="${2 * borderWidthMm}" stroke-linejoin="round" clip-path="url(#face-border-${id})"/></g>`;
}
const m = `<g data-paint-part="M"><path d="${mFace}" fill="${palette.deep}" fill-rule="evenodd" stroke="#1b2b35" stroke-width=".2"/>${goldFaceBorder(mFace, 'M')}<path d="${circle(input.borderRadiusMm)}" fill="none" stroke="${palette.gold}" stroke-width=".65"/>${input.accentCentresMm.map(([x, y], i) => `<path data-paint-part="MS${i + 1}" d="${polygon(Array.from({ length: 16 }, (_, j) => {
  const [a, b] = polar(j % 2 ? input.accentInnerRadiusMm : input.accentOuterRadiusMm, -Math.PI / 2 + j * Math.PI / 8);
  return [a + x, b + y];
}))}" fill="${palette.gold}" stroke="#8f741e" stroke-width=".1" filter="url(#shadow)"/>`).join('')}</g>`;
const fixed = `<g data-fixed-relief="true">${input.starRadiiMm.map(([a, b], i) =>
  `<g filter="url(#shadow)"><path data-paint-part="D${i + 1}" d="${star(a, b)}" fill="${i === 1 ? palette.baby : palette.gold}" stroke="#8f741e" stroke-width=".15"/>${i === 1 ? goldFaceBorder(star(a, b), 'D2') : ''}</g>`).join('')}</g>`;
function rotor(name, ids, colours) {
  const start = original.indexOf(`<g id="${name}-rotor">`);
  const end = original.indexOf(name === 'blue' ? '<g id="gold-rotor">' : '<circle id="fixed-axle-front"');
  assert(start >= 0 && end > start);
  const block = original.slice(start, end);
  const shapes = [...block.matchAll(/<path d="([^"]+)" fill="[^"]+" fill-rule="evenodd" stroke="#573d22" stroke-width="0.45"\/><g fill="none"[\s\S]*?<\/g>/g)];
  assert.equal(shapes.length, ids.length, `Unexpected ${name} part order.`);
  return shapes.map(([, d], i) => ids[i] === 'M' ? `<g transform="translate(320 315)">${m}</g>` :
    `<path data-paint-part="${ids[i]}" d="${d}" fill="${colours[i]}" fill-rule="evenodd" stroke="#263b4a" stroke-width=".35"/>` +
    (colours[i] !== palette.gold ? goldFaceBorder(d, ids[i]) : '')).join('');
}
const blueIds = ['H2', ...Array.from({ length: 8 }, (_, i) => `B${i + 1}`), 'C1', 'H1', 'BT2'];
const goldIds = ['GH', ...Array.from({ length: 8 }, (_, i) => `G${i + 1}`), 'C2', 'F', 'M'];
const blue = rotor('blue', blueIds, blueIds.map(() => palette.deep));
const gold = rotor('gold', goldIds, goldIds.map(id => id.startsWith('G') && id !== 'GH' ? palette.gold : palette.baby));
const full = `<g transform="translate(-320 -315)">${blue}${gold}</g>${fixed}`;
const project = ([x, y], z) => [.94 * x + .24 * y, -.12 * x + .66 * y - .92 * z];
const area = p => p.reduce((sum, a, i) => { const b = p[(i + 1) % p.length]; return sum + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
function gildedSolid(id, points, d, colour, bottom, top, surfaceDetails = '') {
  const sign = Math.sign(area(points));
  const walls = points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    if (sign * (b[1] - a[1]) * -.12 - sign * (b[0] - a[0]) * .66 < 0) return '';
    return `<path d="${polygon([project(a, bottom), project(b, bottom), project(b, top), project(a, top)])}" fill="${palette.gold}" stroke="${palette.gold}" stroke-width=".025"/>`;
  }).join('');
  return `<g data-oblique-part="${id}" data-thickness-mm="${n(top - bottom)}"><g data-gold-sidewall="${id}">${walls}</g><g transform="matrix(.94 -.12 .24 .66 0 ${n(-.92 * top)})"><path d="${d}" fill="${colour}" fill-rule="evenodd"/>${colour !== palette.gold ? goldFaceBorder(d, `oblique-${id}`) : `<path d="${polygon(points)}" fill="none" stroke="${palette.gold}" stroke-width=".12"/>`}${surfaceDetails}</g></g>`;
}
const circlePoints = r => Array.from({ length: 192 }, (_, i) => polar(r, i * Math.PI / 96));
const obliqueM = gildedSolid('M', circlePoints(72), mFace, palette.deep, 0, 3,
  `<path d="${circle(input.borderRadiusMm)}" fill="none" stroke="${palette.gold}" stroke-width=".65"/>`);
const obliqueAccents = input.accentCentresMm.map(([x, y], i) => {
  const points = starPoints(input.accentOuterRadiusMm, input.accentInnerRadiusMm).map(([a, b]) => [a + x, b + y]);
  return gildedSolid(`MS${i + 1}`, points, polygon(points), palette.gold, 3, 6);
}).join('');
const obliqueCarrier = gildedSolid('C', circlePoints(12), circle(12), palette.deep, 10.6, 13.6);
const obliqueFixed = input.starRadiiMm.map(([a, b], i) =>
  gildedSolid(`D${i + 1}`, starPoints(a, b), star(a, b), i === 1 ? palette.baby : palette.gold, 13.6 + i * 3, 16.6 + i * 3)).join('');
const oblique = obliqueM + obliqueAccents + obliqueCarrier + obliqueFixed;
const text = (x, y, value, size = 22, bold = false, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}"${bold ? ' font-weight="bold"' : ''}>${value}</text>`;
const defs = `<defs><filter id="shadow" x="-35%" y="-35%" width="170%" height="170%"><feDropShadow dx=".55" dy=".8" stdDeviation=".55" flood-opacity=".28"/></filter></defs>`;
const rows = [
  ['Deep blue', palette.deep, 'B1-B8, H1/H2, C1, BT1/BT2', 'Rear star, its covers and retainers'],
  ['Gold', palette.gold, 'G1-G8', 'Eight front rays'],
  ['Baby blue', palette.baby, 'F, GH, C2, GT1', 'Front window ring, backing and retainer'],
  ['Deep blue', palette.deep, 'M; handle; exposed face of C', 'Medallion backdrop and handle'],
  ['Gold', palette.gold, 'D1, D3; MS1-MS8; border on M', 'Relief base/top and small accents'],
  ['Baby blue', palette.baby, 'D2', 'Middle relief tier'],
];
fs.writeFileSync(path.join(out, 'colour-scheme.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="400mm" height="320mm" viewBox="0 0 1600 1280" role="img"><title>Midnight and Winter Sky - 3 mm gold face borders</title><desc>Paint proposal based on the actual rotor and latest relief outlines. Reference artwork only, not a laser toolpath. Deep blue rear rotor; gold front rays; baby blue window ring. Blue plywood has a 3 mm-wide gold face border inside its outside outline, plus gold outer sidewalls. Decorative cutouts have no gold border. Angled centre view models nominal 3 mm material thickness. Functional bores and glue/contact surfaces remain bare.</desc>${defs}<rect width="1600" height="1280" fill="#f3efe7"/><g font-family="Arial,sans-serif" fill="#263544">
${text(800, 54, 'MIDNIGHT + WINTER SKY', 36, true, 'middle')}
${text(800, 94, 'Deep-blue and baby-blue faces / 3 mm-wide gold borders on outside outlines only', 22, false, 'middle')}
<rect x="30" y="125" width="825" height="710" rx="16" fill="#fffaf0" stroke="#d4c9b8"/>
<rect x="880" y="125" width="690" height="710" rx="16" fill="#fffaf0" stroke="#d4c9b8"/>
${text(442, 167, 'THE COMPLETE STAR', 24, true, 'middle')}
<g transform="translate(442 493) scale(1.05)">${full}</g>
${text(442, 804, 'Gold borders are painted 3 mm inward, not new cuts.', 20, false, 'middle')}
${[ ['DEEP BLUE', palette.deep], ['WARM GOLD', palette.gold], ['BABY BLUE', palette.baby] ].map(([label, colour], i) =>
  `<rect x="${922 + i * 214}" y="161" width="178" height="67" rx="8" fill="${colour}"/>${text(1011 + i * 214, 257, label, 17, true, 'middle')}${text(1011 + i * 214, 283, colour, 18, false, 'middle')}`).join('')}
${text(1225, 333, 'ANGLED DETAIL - GOLD FACE BORDERS', 23, true, 'middle')}
<g transform="translate(1225 545) scale(3.2)">${oblique}</g>
${text(1225, 745, 'Gold face border: 3 mm wide, inside each outer edge.', 20, false, 'middle')}
${text(1225, 782, 'No gold outlines around decorative cutouts', 20, true, 'middle')}
<rect x="30" y="860" width="1540" height="325" rx="16" fill="#fffaf0" stroke="#d4c9b8"/>
${text(60, 906, 'FACE COLOURS BELOW - BLUE PARTS HAVE 3 mm GOLD OUTER BORDERS', 24, true)}
${rows.map(([name, colour, ids, description], i) => {
  const x = i < 3 ? 65 : 825, y = 959 + i % 3 * 82;
  return `<rect x="${x}" y="${y - 26}" width="28" height="28" rx="4" fill="${colour}" stroke="#8e979d"/>${text(x + 43, y - 4, ids, 21, true)}${text(x + 43, y + 24, description + ' - ' + name, 18)}`;
}).join('')}
${text(800, 1222, 'Outside outlines only. Cutout walls stay their face colour; fitted holes and contact lands stay bare.', 18, false, 'middle')}
${text(800, 1253, 'Paint proposal only. Cutting geometry is unchanged. Keep glue lands, bearing fits and moving hardware free of paint.', 18, false, 'middle')}
</g></svg>\n`);
const demo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 608" role="img" aria-label="Three-colour paint proposal with independent rotor controls">${defs}<g id="blue-rotor">${blue}</g><g id="gold-rotor">${gold}</g><g id="fixed-relief" transform="translate(320 315)">${fixed}</g></svg>`;
fs.writeFileSync(path.join(out, 'assembly-front.svg'), demo.replace('viewBox=', 'width="640mm" height="608mm" viewBox=')
  .replace(`${defs}`, `<title>Current Christmas star with fixed Bethlehem relief and revised rotating M</title><desc>1:1 front reference, not a cutting file. Current gold-bordered blue faces, eight small stars on M and a stationary D1-D3 relief. Front bolt head hidden beneath D3; no printed nut cover.</desc>${defs}`) + '\n');
const mount = report.handleMount;
const handleTop = -mount.holeFromUntaperedEndMm, handleBottom = handleTop + mount.handleLengthMm;
const frontCx = 360, frontCy = 400, starRadius = report.assembledEnvelopeMm.height / 2;
const handleTopY = frontCy + handleTop, handleBottomY = frontCy + handleBottom;
const dimension = (x1, y1, x2, y2) =>
  `<path d="M${x1} ${y1} L${x2} ${y2} M${x1 - 7} ${y1 - 7} l14 14 M${x2 - 7} ${y2 - 7} l14 14" fill="none" stroke="#64727b" stroke-width="1.5"/>`;
fs.writeFileSync(path.join(out, 'assembly-overview.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="900mm" height="${n(handleBottomY + 100)}mm" viewBox="0 0 900 ${n(handleBottomY + 100)}" role="img">
<title>Complete Christmas-star assembly with its full-length stationary handle</title>
<desc>Front elevation at 1:1 in this standalone SVG, not a cutting file. The actual current star artwork is drawn over the complete nominal ${mount.handleLengthMm} mm handle. Its cross-hole is ${mount.holeFromUntaperedEndMm} mm below the untapered end. The handle is not shortened or vertically compressed. Nominal maximum cylindrical handle envelope only; taper, physical hardware fit and strength remain unverified.</desc>
${defs}<rect width="900" height="${n(handleBottomY + 100)}" fill="#f3efe7"/>
<g font-family="Arial,sans-serif" fill="#263544">
${text(450, 38, 'COMPLETE ASSEMBLY - FRONT', 27, true, 'middle')}
${text(450, 66, 'Fixed handle and relief / independently rotating blue and gold stars', 18, false, 'middle')}
<g data-complete-front="true" transform="translate(${frontCx} ${frontCy})">
<rect data-full-handle="true" data-length-mm="${mount.handleLengthMm}" data-hole-from-end-mm="${mount.holeFromUntaperedEndMm}" x="${n(-mount.maximumHandleDiameterMm / 2)}" y="${handleTop}" width="${mount.maximumHandleDiameterMm}" height="${mount.handleLengthMm}" rx="3" fill="${palette.deep}" stroke="#263b4a" stroke-width=".6"/>
${full}</g>
${dimension(frontCx - starRadius, 96, frontCx + starRadius, 96)}
${text(frontCx, 88, `${report.assembledEnvelopeMm.width} mm star`, 20, false, 'middle')}
${dimension(55, frontCy - starRadius, 55, handleBottomY)}
<text transform="translate(33 ${n((frontCy - starRadius + handleBottomY) / 2)}) rotate(-90)" text-anchor="middle" font-size="21">${n(starRadius + handleBottom)} mm overall, nominal</text>
${dimension(735, handleTopY, 735, handleBottomY)}
<text transform="translate(764 ${n((handleTopY + handleBottomY) / 2)}) rotate(-90)" text-anchor="middle" font-size="22">${mount.handleLengthMm} mm / 57 in - complete handle</text>
<path d="M${n(frontCx + mount.maximumHandleDiameterMm / 2)} 900 H420" fill="none" stroke="#64727b" stroke-width="1.5"/>
${text(430, 894, 'Stationary deep-blue handle', 20, true)}
${text(430, 924, `Maximum diameter: ${mount.maximumHandleDiameterMm} mm`, 18)}
${text(430, 965, `Axle: ${mount.holeFromUntaperedEndMm} mm below the mount end`, 18)}
${text(430, 995, 'Top end is hidden behind the star.', 18)}
${text(430, 1065, 'Head hidden inside the fixed relief.', 18)}
${text(430, 1095, 'Locking nut behind the handle.', 18)}
${text(430, 1155, 'See the side view for depth', 18)}
${text(430, 1185, 'and axle hardware.', 18)}
${text(450, n(handleBottomY + 48), 'Uniform scale in both axes. Nominal cylindrical handle envelope; taper is not modelled.', 17, false, 'middle')}
${text(450, n(handleBottomY + 78), 'Reference only, not a cutting file or a verified hardware/load specification.', 17, false, 'middle')}
</g></svg>\n`);
fs.writeFileSync(path.join(out, 'START-HERE.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Midnight and Winter Sky - 3 mm gold face borders</title><style>body{margin:0;background:#f3efe7;color:#263544;font:18px/1.5 system-ui,sans-serif}main{max-width:1300px;margin:auto;padding:28px}h1,h2{line-height:1.2}img,svg{max-width:100%;height:auto}table{border-collapse:collapse;width:100%}td,th{border:1px solid #c8b99a;padding:10px;text-align:left}a{color:#145b8b}.chip{display:inline-block;width:25px;height:25px;vertical-align:middle;border:1px solid #8e979d;margin-right:8px}.demo{display:grid;grid-template-columns:1fr 1fr;gap:25px;align-items:center}label{display:block;margin:20px 0}input{width:100%}@media(max-width:800px){.demo{grid-template-columns:1fr}}</style><main><h1>Midnight and Winter Sky - 3 mm gold face borders</h1><p><b>Deep-blue and baby-blue plywood faces have a 3 mm-wide metallic-gold border along their outside outlines only.</b> Measure the border inward from the cut edge; it is visible from the front, not just on the sidewalls. Do not outline decorative cutouts. Gold parts remain gold throughout. Keep the eight rear rays deep blue and the eight front rays gold rather than alternating face colours around either rotor.</p><p><a href="colour-scheme.svg">Open the scalable paint board</a> | <a href="colour-scheme.png">Rendered picture</a>. Screen hex values are visual targets, not paint-brand matches or a metallic reflectance specification. The borders are shown at their actual 3 mm design width on the part geometry, not as new cuts or engraving. The angled centre view also shows gold outer sidewalls on nominal 3 mm plywood. Border width and material thickness are separate dimensions.</p><img src="colour-scheme.svg" alt="Full star with 3 mm-wide gold outer face borders on blue parts, plus an angled centre detail"/>
<h2>Face-colour key</h2><p><b>The table specifies the main face colours. Blue plywood gets a 3 mm gold outer face border and gold outer sidewalls, with no gold border around internal cutouts.</b></p><table><tr><th>Face colour</th><th>Parts</th><th>Placement</th></tr>${rows.map(([name, colour, ids, description]) => `<tr><td><span class="chip" style="background:${colour}"></span>${name}<br><code>${colour}</code></td><td>${ids}</td><td>${description}</td></tr>`).join('')}</table>
<p>For the centre, rear to front: <b>deep-blue M, gold D1, baby-blue D2, gold D3</b>. M and D2 each get the same 3 mm-wide gold outer face border. The eight small glued stars and existing narrow circular border on M remain gold. C is hidden; leave its bonding/contact surfaces bare. Suggested finishes: satin deep blue and baby blue, metallic gold. No new engraving or decorative cutter paths are required.</p>
<h2>Check the colours as the rotors move</h2><div class="demo">${demo}<section><p>The medallion and eight small gold stars turn with the front rotor. The gold/baby-blue/gold centre relief remains fixed.</p><label>Gold-ray rotor <input id="gold-angle" type="range" min="-180" max="180" value="0"></label><label>Deep-blue rear rotor <input id="blue-angle" type="range" min="-180" max="180" value="0"></label><button id="reset">Reset</button><p>The reference pose uses the existing 22.5-degree ray offset; colour does not change the independent mechanism.</p></section></div>
<h2>Gold borders, rear faces and handle</h2><ul><li><b>Deep-blue plywood:</b> a 3 mm-wide gold border on the front face along the outside outline of rear rays, exposed covers/retainers and M, plus gold outer sidewalls.</li><li><b>Baby-blue plywood:</b> the same 3 mm-wide outer face border on the window ring, exposed structural plates and middle relief D2, plus gold outer sidewalls.</li><li><b>Decorative cutouts:</b> no gold face outlines. Their walls follow the part's face colour. The inner edge of the window ring is not an outside outline and gets no added gold border.</li><li><b>Gold plywood:</b> gold faces and gold edges. Do not leave black laser char as a fourth dominant colour.</li><li>The 3 mm width is measured inward, perpendicular to the outside edge. At narrow tips the borders naturally meet. If a decorative opening lies within that band, keep the opening clear; do not extend the gold around the rest of the opening.</li><li>Rear faces follow their part colours: rear rotor deep blue; front rays gold; front structural plates baby blue. All hidden glue lands remain bare.</li><li>The round handle stays deep blue; the face-border treatment is for plywood parts. Keep its clamped seating faces and bolt opening free of paint build-up.</li><li>Leave bearings, metal sleeves, threads and metal contact surfaces unpainted. <b>Functional holes are not decorative cutouts:</b> do not coat bearing bores, hex pockets, bolt holes, screw holes or tip attachment holes. The nominal 7.7 mm round hole and 12.8 mm AF pockets have no added paint allowance.</li></ul>
<h2>Practical painting order</h2><ol><li>Clean loose char, smooth and seal exposed cut sidewalls following your chosen finish manufacturer's directions. Mask fitted bores, bonding lands and hardware contact surfaces.</li><li>Pre-paint blue faces and decorative cutout walls on separate pieces and allow them to dry as directed. Leave bonding lands bare.</li><li>Mark a 3 mm inward offset from each outside cut edge. Mask the blue interior, then paint the exposed 3 mm face band and outer sidewall metallic gold. Do not create borders around the internal cutouts. Finish the separate small stars gold as well.</li><li>Remove the masks as directed by the coating manufacturer. Allow coatings and adhesive to cure fully. Assemble and check both rotors through full turns for rubbing. Paint adds thickness; digital clearances are not a physical test.</li></ol><p><b>No cutting files, kit ZIPs or hardware dimensions have been changed.</b> This is a separate paint proposal based on the existing geometry. The coloured reference is not a laser file.</p></main><script>for(const colour of ['blue','gold']){const input=document.getElementById(colour+'-angle');input.addEventListener('input',()=>document.getElementById(colour+'-rotor').setAttribute('transform','rotate('+input.value+' 320 315)'));}document.getElementById('reset').addEventListener('click',()=>{for(const colour of ['blue','gold']){const input=document.getElementById(colour+'-angle');input.value='0';input.dispatchEvent(new Event('input'));}});</script></html>\n`);
assert.deepEqual(hashes(), before, 'Existing artwork or laser kit changed.');
assert(borderChecks.every(p => p.outlinedContours === 1 && p.borderWidthMm === 3));
assert(borderChecks.filter(p => /^B\d/.test(p.id)).every(p => p.internalContoursExcluded === 11));
assert.equal(borderChecks.find(p => p.id === 'F').internalContoursExcluded, 13);
console.log(JSON.stringify({ palette, goldFaceBorderWidthMm: borderWidthMm, borderPlacement: 'outside outlines only',
  originalAndKitFilesPreserved: files.length, borderChecks, relief: ['gold', 'baby blue', 'gold'],
  angledDetailNominalThicknessMm: 3 }, null, 2));
