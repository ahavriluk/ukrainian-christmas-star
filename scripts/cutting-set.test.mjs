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
