import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

export const baseSheets = [
  'sheet-01-rays.svg',
  'sheet-02-rays.svg',
  'sheet-03-gold-rays.svg',
  'sheet-04-blue-back-and-gold-center.svg',
  'sheet-05-blue-front-and-infill.svg',
  'sheet-06-gold-window-plates.svg',
];
const centreSheet = 'sheet-07-bethlehem-centre.svg';
const sha256 = content => createHash('sha256').update(content).digest('hex');
const read = (root, ...names) => fs.readFileSync(path.join(root, ...names), 'utf8');
const occurrences = (source, expression) => [...source.matchAll(expression)].length;

export function omitOriginalMedallion(svg) {
  for (const id of ['cut-M', 'engrave-M']) {
    const expression = new RegExp(`<g id="${id}"[^>]*>[\\s\\S]*?<\\/g>`, 'g');
    assert.equal(occurrences(svg, expression), 1, `Expected exactly one ${id}`);
    svg = svg.replace(expression, '');
  }
  return svg.replace(/<desc>[\s\S]*?<\/desc>/, '<desc>Current sheet 04: H2 and C2 only. The original M cut and all original M engraving are omitted. Cut revised M on sheet 07. Units mm, 1:1, 498 x 304.8 mm. Red through cut, blue line engrave. No kerf compensation.</desc>');
}

function inspectSheet(name, svg) {
  assert.match(svg, /width="498mm" height="304\.8mm" viewBox="0 0 498 304\.8"/);
  assert(!/<(?:text|image|use|clipPath|style)\b|\btransform=/.test(svg), `${name}: unexpected non-toolpath content`);
  const isCentre = name === centreSheet;
  const partIds = [...svg.matchAll(isCentre ? /data-part-id="([^"]+)"/g : /id="cut-([^"]+)"/g)].map(m => m[1]);
  const cutBlocks = isCentre
    ? [...svg.matchAll(/<g data-operation="cut"[^>]*>([\s\S]*?)<\/g>/g)].map(m => m[1])
    : [svg.match(/<g id="CUT-RED"[^>]*>([\s\S]*)<\/g>\s*<\/svg>/)?.[1]];
  assert(cutBlocks.every(Boolean), `${name}: missing cut operation`);
  const cuts = cutBlocks.join('\n');
  for (const [, d] of cuts.matchAll(/<path d="([^"]+)"/g)) {
    assert.equal(occurrences(d, /[Mm]/g), 1, `${name}: expected one contour per path`);
    assert.match(d, /[Zz]\s*$/, `${name}: open cut path`);
  }
  const engraving = isCentre
    ? [...svg.matchAll(/<g data-operation="engrave"[^>]*>([\s\S]*?)<\/g>/g)].map(m => m[1]).join('\n')
    : svg.match(/<g id="ENGRAVE-BLUE"[^>]*>([\s\S]*?)<\/g>\s*<g id="CUT-RED"/)?.[1];
  assert.equal(typeof engraving, 'string', `${name}: missing engraving operation`);
  return {
    file: name,
    widthMm: 498,
    heightMm: 304.8,
    partIds,
    cutContours: occurrences(cuts, /<(?:path|circle)\b/g),
    engravingPaths: occurrences(engraving, /<path\b/g),
    sha256: sha256(svg),
  };
}

export function currentCuttingSet(root) {
  const base = JSON.parse(read(root, 'base-kit', 'validation.json'));
  const centre = JSON.parse(read(root, 'bethlehem-star-laser-kit', 'validation.json'));
  const inputs = JSON.parse(read(root, 'bethlehem-star-laser-kit', 'design-inputs.json'));
  assert.equal(base.status, 'passed');
  assert.equal(base.plywoodNominalThicknessMm, 3);
  assert.equal(inputs.plywoodThicknessMm, base.plywoodNominalThicknessMm);
  assert.equal(inputs.carrierHoleMm, 7.7);
  assert.equal(inputs.hexAcrossFlatsMm, 12.8);
  assert.equal(centre.revision, inputs.revision);
  assert.equal(centre.includesCoupon, false);
  const output = new Map(baseSheets.map(name => {
    const original = read(root, 'base-kit', name);
    return [name, name.startsWith('sheet-04-') ? omitOriginalMedallion(original) : original];
  }));
  const centreSvg = read(root, 'bethlehem-star-laser-kit', 'CUT-01-plywood.svg');
  assert.equal(sha256(centreSvg), centre.cutFiles.find(f => f.name === 'CUT-01-plywood.svg').sha256);
  output.set(centreSheet, centreSvg);
  const sheets = [...output].map(([name, svg]) => inspectSheet(name, svg));
  const ids = sheets.flatMap(s => s.partIds);
  const expected = [
    ...Array.from({ length: 8 }, (_, i) => `B${i + 1}`),
    ...Array.from({ length: 8 }, (_, i) => `G${i + 1}`),
    'H1', 'H2', 'C1', 'C2', 'F', 'GH', 'M', 'BT1', 'BT2', 'GT1',
    'C', 'D1', 'D2', 'D3',
    ...Array.from({ length: 8 }, (_, i) => `MS${i + 1}`),
  ];
  assert.deepEqual([...ids].sort(), expected.sort(), 'Missing or duplicate production pieces');
  assert.equal(sheets[3].partIds.includes('M'), false);
  assert.equal(sheets[6].engravingPaths, 1, 'Revised M must have only the circular border engraving');
  const cutContours = sheets.reduce((sum, s) => sum + s.cutContours, 0);
  assert.equal(cutContours, base.productionContours - 6 + centre.cutFiles[0].cutContourCount);
  assert.equal(cutContours, 283);
  const manifest = {
    revision: 'CURRENT-BETHLEHEM-02-GOLD-BORDER-3MM',
    status: 'digital-geometry-checked-physical-tests-pending',
    units: 'mm',
    material: 'nominal 3 mm laser-compatible birch plywood',
    sheetCount: sheets.length,
    pieceCount: ids.length,
    cutContours,
    engravingPaths: sheets.reduce((sum, s) => sum + s.engravingPaths, 0),
    includesCoupon: false,
    kerfCompensationMm: 0,
    carrierHoleMm: inputs.carrierHoleMm,
    hexAcrossFlatsMm: inputs.hexAcrossFlatsMm,
    goldOuterFaceBorderWidthMm: 3,
    notes: [
      'Cut each of these seven sheets once; do not also cut the base or centre-only source sheets.',
      'Sheet 04 omits the original M and its star/cross engraving. Revised M is on sheet 07.',
      'Gold face borders are paint only and add no cut or engraving paths.',
      'Bells, ties, glue thickness, strength, fit and full physical rotation remain untested.',
    ],
    sheets,
  };
  return { output, manifest };
}

export function writeCuttingSet(root) {
  const { output, manifest } = currentCuttingSet(root);
  const folder = path.join(root, 'laser-current');
  fs.mkdirSync(folder, { recursive: true });
  for (const [name, svg] of output) fs.writeFileSync(path.join(folder, name), svg);
  fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

export function verifyCuttingSet(root) {
  const { output, manifest } = currentCuttingSet(root);
  const folder = path.join(root, 'laser-current');
  assert.deepEqual(fs.readdirSync(folder).sort(), [...output.keys(), 'manifest.json'].sort());
  for (const [name, svg] of output) {
    assert.equal(read(root, 'laser-current', name), svg, `Stale current toolpath: ${name}`);
  }
  assert.deepEqual(JSON.parse(read(root, 'laser-current', 'manifest.json')), manifest, 'Stale current manifest');
  return manifest;
}
