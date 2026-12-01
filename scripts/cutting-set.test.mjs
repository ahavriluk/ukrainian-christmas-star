import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { baseSheets, currentCuttingSet, omitOriginalMedallion, verifyCuttingSet } from './cutting-set.mjs';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const read = (...names) => fs.readFileSync(path.join(root, ...names), 'utf8');

test('current seven-sheet package includes each required part once and matches its sources', () => {
  const report = verifyCuttingSet(root);
  assert.equal(report.pieceCount, 38);
  assert.equal(report.includesCoupon, false);
  assert.equal(report.sheets.flatMap(s => s.partIds).filter(id => id === 'M').length, 1);
});

test('merging the centre removes only old M toolpaths and preserves all other base sheet geometry', () => {
  const { output } = currentCuttingSet(root);
  for (const name of baseSheets) {
    const before = read('base-kit', name);
    const after = output.get(name);
    if (!name.startsWith('sheet-04-')) {
      assert.equal(after, before);
      continue;
    }
    const paths = svg => [...svg.matchAll(/<(?:path|circle)\b[^>]*\/>/g)].map(m => m[0]);
    for (const id of ['engrave-H2', 'cut-H2', 'cut-C2']) {
      const group = svg => svg.match(new RegExp(`<g id="${id}"[^>]*>[\\s\\S]*?<\\/g>`))?.[0];
      assert.equal(group(after), group(before));
    }
    assert.equal(after.includes('id="cut-M"'), false);
    assert.equal(after.includes('id="engrave-M"'), false);
    assert(paths(after).length < paths(before).length);
  }
  assert.equal(output.get('sheet-07-bethlehem-centre.svg'), read('bethlehem-star-laser-kit', 'CUT-01-plywood.svg'));
});

test('a changed or ambiguous base M layout stops packaging instead of retaining duplicate artwork', () => {
  const svg = read('base-kit', baseSheets[3]);
  assert.throws(() => omitOriginalMedallion(svg.replace('id="cut-M"', 'id="cut-other"')), /exactly one cut-M/);
  assert.throws(() => omitOriginalMedallion(svg.replace('</svg>', '<g id="cut-M"></g></svg>')), /exactly one cut-M/);
});

test('paint borders remain inside outside outlines and never add cutter operations', () => {
  const svg = read('christmas-star-colour-scheme', 'colour-scheme.svg');
  const borders = [...svg.matchAll(/<g data-gold-face-border="([^"]+)" data-border-mm="3">([\s\S]*?)<\/g>/g)];
  assert.equal(borders.length, 20);
  for (const [, id, content] of borders) {
    assert.match(content, /clip-rule="evenodd"/, id);
    const borderPath = content.match(/<\/defs>(<path[^>]+>)/)?.[1];
    assert(borderPath, id);
    assert.match(borderPath, /stroke-width="6"/, id);
    assert.equal([...borderPath.matchAll(/[Mm](?=[-+\d])/g)].length, 1, id);
  }
});

test('regenerated assembly guide uses the flipped bolt and Bethlehem front finish', () => {
  const guide = read('base-kit', 'START-HERE.html');
  const finish = guide.match(/<h2 id="front-finish">([\s\S]*?)<h2 id="bearing-fit">/)?.[1];
  assert(finish, 'Missing current front-finish section');
  assert.match(finish, /Front finish: stationary Bethlehem-star laser SVG kit/);
  assert.match(finish, /BH bolt head at the front, N1 steel locking nut at the rear/);
  assert.match(finish, /BH head - C - W3 - S3 - GB1 inner race - S2 - BB1 inner race - S1 - W2 - HANDLE - W1 - N1 rear locking nut/);
  assert.match(finish, /\.\.\/bethlehem-star-laser-kit\/START-HERE\.html/);
  assert.match(finish, /Do not glue or screw the fixed relief to M or either rotor/);
  assert(!guide.includes('Front finish: steel locking nut with a removable printed cover'));
  assert(!guide.includes('Install <b>BH bolt head - W1 washer - HANDLE'));
  assert(!guide.includes('assemble: <b>BH head, W1 washer, HANDLE'));
  assert.match(guide, /<details><summary>Legacy axle candidate and screening calculations/);
});

test('main guide displays only current front, side and seven production-sheet illustrations', () => {
  const guide = read('base-kit', 'START-HERE.html');
  assert.match(guide, /data-current-front src="\.\.\/christmas-star-colour-scheme\/assembly-front\.svg"/);
  assert.match(guide, /data-current-side src="current-assembly-side\.svg"/);
  assert.equal([...guide.matchAll(/data-current-sheet="\d+"/g)].length, 7);
  assert(!guide.includes('printed-cover-front'));
  assert(!/<img[^>]+src="(?:assembly-preview|independent-rotation-side-view)\.svg"/.test(guide));
  const activeGuide = guide.replace(/<details\b[^>]*>[\s\S]*?<\/details>/g, '');
  assert(!/href="(?:assembly-preview\.svg|independent-rotation-side-view\.svg|CAP1\/)/.test(activeGuide));
  assert(!guide.includes('each of the six production files'));
  assert(!guide.includes('original engraved Bethlehem-star medallion'));
  const front = read('christmas-star-colour-scheme', 'assembly-front.svg');
  assert(front.indexOf('id="gold-rotor"') < front.indexOf('id="fixed-relief"'));
  for (const id of ['D1', 'D2', 'D3', ...Array.from({ length: 8 }, (_, i) => `MS${i + 1}`)]) {
    assert.match(front, new RegExp(`data-paint-part="${id}"`));
  }
});

test('current section derives carrier, pockets and head positions from current inputs', () => {
  const input = JSON.parse(read('bethlehem-star-laser-kit', 'design-inputs.json'));
  const base = JSON.parse(read('base-kit', 'validation.json'));
  const side = read('base-kit', 'current-assembly-side.svg');
  const path = [...side.matchAll(/data-clamp-part="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(path, ['N1', 'W1', 'HANDLE', 'W2', 'S1', 'BB1', 'S2', 'GB1', 'S3', 'W3', 'C', 'BH']);
  const positions = id => side.match(new RegExp(`data-section-part="${id}" data-z-mm="([^"]+)"`))[1].split(' ').map(Number);
  const carrierRear = base.handleMount.frontWasherRangeZMm[1];
  assert.deepEqual(positions('C'), [carrierRear, carrierRear + input.plywoodThicknessMm]);
  const [headRear, headFront] = positions('BH');
  assert.equal(headRear, positions('D1')[0]);
  assert(Math.abs(headFront - headRear - input.assumedBoltHeadHeightMm) < .00001);
  assert(headFront < positions('D3')[0]);
});
