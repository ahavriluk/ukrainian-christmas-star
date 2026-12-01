import assert from 'node:assert/strict';

export function currentSideView(report, input) {
  const m = report.mechanism, mount = report.handleMount, t = input.plywoodThicknessMm;
  assert.equal(t, report.plywoodNominalThicknessMm);
  const n = value => Number(value.toFixed(5));
  const text = (x, y, value, size = 20, anchor = 'start') =>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${value}</text>`;
  const carrierRear = mount.frontWasherRangeZMm[1];
  const d1Rear = carrierRear + t, d3Rear = d1Rear + 2 * t;
  const headFront = d1Rear + input.assumedBoltHeadHeightMm;
  const scale = 7, cx = 560, y = z => 427 + (z - 38) * scale;
  const section = (id, rear, front, radius, boreRadius, colour) => {
    const bands = boreRadius ? [[-radius, -boreRadius], [boreRadius, radius]] : [[-radius, radius]];
    return `<g data-section-part="${id}" data-z-mm="${n(rear)} ${n(front)}">` +
      bands.map(([a, b]) => `<rect x="${n(cx + a * scale)}" y="${n(y(rear))}" width="${n((b - a) * scale)}" height="${n((front - rear) * scale)}" fill="${colour}" stroke="#665a48" stroke-width=".7"/>`).join('') + '</g>';
  };
  const chain = [
    ['N1', 'REAR NUT', '#aeb6bb'], ['W1', 'washer', '#c4ccd1'], ['HANDLE', 'wood', '#cdb18a'],
    ['W2', 'washer', '#c4ccd1'], ['S1', 'metal', '#499385'], ['BB1', 'inner race', '#99adbf'],
    ['S2', 'metal', '#d08075'], ['GB1', 'inner race', '#99adbf'], ['S3', 'metal', '#b69bce'],
    ['W3', 'washer', '#c4ccd1'], ['C', 'carrier', '#12375C'], ['BH', 'FRONT HEAD', '#d4af37'],
  ];
  const chainArt = chain.map(([id, label, colour], i) => {
    const x = 35 + i * 128;
    return `<g data-clamp-part="${id}"><rect x="${x}" y="128" width="116" height="66" rx="6" fill="${colour}"/>` +
      `<g fill="${id === 'C' ? '#fff' : '#263544'}">${text(x + 58, 155, id, 21, 'middle')}${text(x + 58, 179, label, 13, 'middle')}</g></g>` +
      (i < chain.length - 1 ? `<path d="M${x + 117} 161 h9" stroke="#64727b" marker-end="url(#arrow)"/>` : '');
  }).join('');
  const leader = (x1, y1, x2, y2) => `<path d="M${n(x1)} ${n(y1)} L1090 ${y2} H${x2}" fill="none" stroke="#64727b" stroke-width="1.2"/>`;
  const sectionArt =
    section('M', m.goldBodyEndZMm - t, m.goldBodyEndZMm, input.medallionDiameterMm / 2, input.medallionCentreHoleMm / 2, '#12375C') +
    section('S3', m.goldBearingFacesZMm[1], mount.frontWasherRangeZMm[0], 6, 4.1, '#b69bce') +
    section('W3', ...mount.frontWasherRangeZMm, mount.washerOdMm / 2, mount.washerIdMm / 2, '#aeb6bb') +
    section('C', carrierRear, d1Rear, input.carrierDiameterMm / 2, input.carrierHoleMm / 2, '#12375C') +
    input.starRadiiMm.map(([radius], i) => section(`D${i + 1}`, d1Rear + i * t, d1Rear + (i + 1) * t,
      radius, i < 2 ? input.hexAcrossFlatsMm / Math.sqrt(3) : 0, i === 1 ? '#A9D6ED' : '#D4AF37')).join('') +
    section('shaft-sketch', 38, d1Rear, input.carrierHoleMm / 2, 0, '#65717a') +
    section('BH', d1Rear, headFront, input.hexAcrossFlatsMm / Math.sqrt(3) - .15, 0, '#aeb6bb');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400mm" height="205mm" viewBox="0 0 1600 820" role="img">
<title>Current assembly: rear locking nut and front bolt head inside the Bethlehem relief</title>
<desc>Current clamp path and uniformly scaled front-centre section. C and D1-D3 are stationary; M rotates. Head height is an assumption, not measured hardware. The clamp-path boxes are schematic and not to scale. The centre section uses seven display units per mm in both directions. No CAP1 cover.</desc>
<defs><marker id="arrow" markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0 L5 2.5 L0 5 Z" fill="#64727b"/></marker></defs>
<rect width="1600" height="820" fill="#fffaf0"/>
<g font-family="Arial,sans-serif" fill="#263544">
${text(800, 44, 'CURRENT BETHLEHEM CENTRE - FLIPPED BOLT', 29, 'middle')}
${text(800, 82, 'Rear LEFT / front RIGHT. Clamp-path boxes are schematic, not to scale.', 20, 'middle')}
${chainArt}
${text(800, 236, 'The bolt head sits inside D1 + D2; D3 covers it. The locking nut is behind the handle.', 22, 'middle')}
${text(800, 274, 'C and D1-D3 stay fixed. M and its eight glued stars rotate with the gold-ray rotor.', 21, 'middle')}
${text(40, 331, 'FRONT-CENTRE SECTION: rear UP / front DOWN', 23)}
${text(40, 365, 'Uniform scale; cut through a long star ray. Small accents and screws are out of section.', 19)}
<g data-section-scale="${scale}">${sectionArt}</g>
${leader(cx + 72 * scale, y(40.5), 1110, 414)}
${text(1120, 421, 'M: rotating retainer', 20)}
${leader(cx + 8 * scale, y(48.8), 1110, 454)}
${text(1120, 461, 'S3 + W3 remain metal', 20)}
${leader(cx + 12 * scale, y(carrierRear + t / 2), 1110, 494)}
${text(1120, 501, `C: stationary / ${input.carrierHoleMm} mm hole`, 20)}
${leader(cx, y(d1Rear + input.assumedBoltHeadHeightMm / 2), 1110, 534)}
${text(1120, 541, 'BH inside both hex pockets', 20)}
${leader(cx + 44 * scale, y(d3Rear + t / 2), 1110, 574)}
${text(1120, 581, 'D3: solid front star', 20)}
${text(560, 648, `${input.hexAcrossFlatsMm} mm AF pockets / ${n(2 * t)} mm cavity / assumed ${input.assumedBoltHeadHeightMm} mm head`, 20, 'middle')}
${text(560, 683, `Carrier + three tiers: ${n(4 * t)} mm. Nominal crown gap: ${n(d3Rear - headFront)} mm.`, 20, 'middle')}
${text(800, 735, 'Do not glue or screw the fixed relief to M. Verify carrier strength, axle fit and full independent rotation.', 21, 'middle')}
${text(800, 780, 'Reference only, not a cut file. Head/shaft sketches do not establish actual journal fit or hardware dimensions.', 19, 'middle')}
</g></svg>\n`;
}
