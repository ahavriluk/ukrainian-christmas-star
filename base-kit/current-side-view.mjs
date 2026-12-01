import assert from 'node:assert/strict';

export function currentSideView(report, input, layers) {
  const m = report.mechanism, mount = report.handleMount, t = input.plywoodThicknessMm;
  assert.equal(t, report.plywoodNominalThicknessMm);
  assert.equal(layers.length, 10, 'The complete side assembly needs five plywood layers per rotor.');
  const n = value => Number(value.toFixed(5));
  const text = (x, y, value, size = 20, anchor = 'start') =>
    `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}">${value}</text>`;
  const carrierRear = mount.frontWasherRangeZMm[1];
  const d1Rear = carrierRear + t, d3Rear = d1Rear + 2 * t;
  const headFront = d1Rear + input.assumedBoltHeadHeightMm;
  const handleTop = -mount.holeFromUntaperedEndMm, handleBottom = handleTop + mount.handleLengthMm;
  const [poleRear, poleFront] = mount.handleFullRangeZMm;
  const [seatRear, seatFront] = mount.handleSeatRangeZMm;
  const flatHalfLength = mount.flatLengthMm / 2;
  const rect = (x, y, width, height, colour) =>
    `<rect x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="${colour}" stroke="#665a48" stroke-width=".08"/>`;
  const block = (id, range, radius, bore, colour, centreY = 0) => {
    const bands = bore ? [[-radius, -bore], [bore, radius]] : [[-radius, radius]];
    return `<g data-model-part="${id}" data-z-mm="${range.map(n).join(' ')}" data-radius-mm="${n(radius)}">` +
      bands.map(([a, b]) => rect(range[0], centreY + a, range[1] - range[0], b - a, colour)).join('') + '</g>';
  };
  const handle = `<g data-full-handle="true" data-length-mm="${mount.handleLengthMm}" data-hole-from-end-mm="${mount.holeFromUntaperedEndMm}">
<path d="M${poleRear} ${handleTop} H${poleFront} V${-flatHalfLength} H${seatFront} V${flatHalfLength} H${poleFront} V${handleBottom} H${poleRear} V${flatHalfLength} H${seatRear} V${-flatHalfLength} H${poleRear} Z
M${seatRear} ${-mount.crossHoleDiameterMm / 2} H${seatFront} V${mount.crossHoleDiameterMm / 2} H${seatRear} Z" fill="#12375C" fill-rule="evenodd" stroke="#263b4a" stroke-width=".15"/></g>`;
  const rotorArt = layers.map(layer => block(layer.ids.join(' '), layer.range, layer.radius, layer.bore / 2,
    layer.range[0] < m.goldStartZMm ? '#12375C' : layer.ids.includes('M') ? '#12375C' :
      layer.ids.includes('G1') ? '#D4AF37' : '#A9D6ED')).join('');
  const shim = report.printedShims;
  const shimArt = [['blue', 0, m.blueBearingFacesZMm], ['gold', m.goldStartZMm, m.goldBearingFacesZMm]]
    .map(([rotor, start, faces]) =>
      block(`${rotor}-rear-shim`, [start + t, faces[0]], shim.outsideDiameterMm / 2, shim.insideDiameterMm / 2, '#c18a51') +
      block(`${rotor}-front-shim`, [faces[1], start + 4 * t], shim.outsideDiameterMm / 2, shim.insideDiameterMm / 2, '#c18a51')).join('');
  const hardware = [
    ['N1', [mount.headWasherRangeZMm[0] - mount.nutHeightMm, mount.headWasherRangeZMm[0]], 7.5, 4, '#aeb6bb'],
    ['W1', mount.headWasherRangeZMm, mount.washerOdMm / 2, mount.washerIdMm / 2, '#aeb6bb'],
    ['W2', mount.rearWasherRangeZMm, mount.washerOdMm / 2, mount.washerIdMm / 2, '#aeb6bb'],
    ['S1', [m.stationaryWasherFacesZMm[0], m.blueBearingFacesZMm[0]], 6, 4.1, '#499385'],
    ['BB1', m.blueBearingFacesZMm, report.bearingMeasuredMm.outerDiameter / 2, report.bearingMeasuredMm.innerDiameter / 2, '#99adbf'],
    ['S2', [m.blueBearingFacesZMm[1], m.goldBearingFacesZMm[0]], 6, 4.1, '#d08075'],
    ['GB1', m.goldBearingFacesZMm, report.bearingMeasuredMm.outerDiameter / 2, report.bearingMeasuredMm.innerDiameter / 2, '#99adbf'],
    ['S3', [m.goldBearingFacesZMm[1], mount.frontWasherRangeZMm[0]], 6, 4.1, '#b69bce'],
    ['W3', mount.frontWasherRangeZMm, mount.washerOdMm / 2, mount.washerIdMm / 2, '#aeb6bb'],
    ['C', [carrierRear, d1Rear], input.carrierDiameterMm / 2, input.carrierHoleMm / 2, '#12375C'],
    ...input.starRadiiMm.map(([radius], i) => [`D${i + 1}`, [d1Rear + i * t, d1Rear + (i + 1) * t],
      radius, i < 2 ? input.hexAcrossFlatsMm / Math.sqrt(3) : 0, i === 1 ? '#A9D6ED' : '#D4AF37']),
  ];
  const hardwareArt = hardware.map(args => block(...args)).join('');
  const accents = input.accentCentresMm.map(([, cy], i) => block(`MS${i + 1}`,
    [m.goldBodyEndZMm, m.goldBodyEndZMm + input.accentThicknessMm], input.accentOuterRadiusMm, 0, '#D4AF37', cy)).join('');
  const fasteners = [['blue', 0], ['gold', m.goldStartZMm]].map(([rotor, start]) =>
    `<g data-fastener-envelope="${rotor}" fill="none" stroke="#64727b" stroke-dasharray=".7 .7" stroke-width=".12">` +
    [-1, 1].map(sign => [ [start - m.maximumRearFastenerProjectionMm, start],
      [start + 5 * t, start + 5 * t + m.maximumFrontFastenerProjectionMm] ].map(([a, b]) =>
      `<rect x="${n(a)}" y="${sign * report.hubMountPatternMm.square / 2 - 3}" width="${n(b - a)}" height="6"/>`).join('')).join('') + '</g>').join('');
  const shaft = block('shaft-sketch', [d1Rear - mount.boltLengthUnderHeadMm, d1Rear], input.carrierHoleMm / 2, 0, '#65717a');
  const boltHead = block('BH', [d1Rear, headFront], input.hexAcrossFlatsMm / Math.sqrt(3) - .15, 0, '#aeb6bb');
  const model = handle + rotorArt + shimArt + hardwareArt + accents + fasteners + shaft + boltHead;
  const fullScale = .8, fullX = 230, fullY = 350;
  const detailScale = 5, detailX = z => 910 + z * detailScale;
  const layerTags = layers.map((layer, i) => {
    const x = detailX((layer.range[0] + layer.range[1]) / 2), gold = i >= 5;
    return `<path d="M${n(x)} 191 V205" stroke="#64727b"/><circle cx="${n(x)}" cy="183" r="6" fill="${gold ? '#D4AF37' : '#12375C'}"/>
${text(n(x), 187, i % 5 + 1, 11, 'middle')}`;
  }).join('');
  const layerKey = layers.map((layer, i) => {
    const x = i < 5 ? 650 : 1110, y = 1010 + i % 5 * 40;
    return text(x, y, `${i % 5 + 1}. ${layer.label}: ${layer.range.map(n).join('-')} mm`, 18);
  }).join('');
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
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400mm" height="615mm" viewBox="0 0 1600 2460" role="img">
<title>Complete current side assembly with full-length handle, both rotors and enlarged axle details</title>
<desc>Full side projection and separately enlarged, cropped axle detail derived from the production plywood layers, measured bearing envelope and nominal handle mount. The full ${mount.handleLengthMm} mm handle is unbroken. Both rotor diameters and layer positions use uniform scale in both axes; the side profiles are radial swept envelopes, not solid disks. Bearings, metal hardware and shaft outlines are envelopes or sketches, not verified race, thread or fastener profiles. The lower drawing explains the front relief and clamp path. No CAP1 cover.</desc>
<defs><clipPath id="axle-crop"><rect x="650" y="205" width="660" height="650"/></clipPath></defs>
<rect width="1600" height="2460" fill="#fffaf0"/>
<g font-family="Arial,sans-serif" fill="#263544">
${text(800, 44, 'COMPLETE SIDE ASSEMBLY + ENLARGED AXLE DETAIL', 28, 'middle')}
${text(270, 90, 'FULL SIDE - COMPLETE HANDLE', 22, 'middle')}
${text(270, 120, 'Rear LEFT / front RIGHT', 18, 'middle')}
<g data-full-side="true" data-view-scale="${fullScale}" transform="translate(${fullX} ${fullY}) scale(${fullScale})">${model}</g>
<path d="M145 ${fullY + handleTop * fullScale} V${n(fullY + handleBottom * fullScale)} M137 ${fullY + handleTop * fullScale} h16 M137 ${n(fullY + handleBottom * fullScale)} h16" fill="none" stroke="#64727b"/>
<text transform="translate(121 ${n(fullY + (handleTop + handleBottom) * fullScale / 2)}) rotate(-90)" text-anchor="middle" font-size="21">${mount.handleLengthMm} mm / 57 in - unbroken handle</text>
<path d="M${n(fullX + 7.5 * fullScale)} 160 H345 V181 M${n(fullX + 34.5 * fullScale)} 190 H330 V226 M${n(fullX + 60 * fullScale)} ${fullY} H345 V301" fill="none" stroke="#64727b"/>
${text(355, 185, 'Blue rotor', 19)}
${text(355, 230, 'Gold rotor', 19)}
${text(355, 305, 'Fixed relief', 19)}
${text(320, 960, 'Fixed handle', 20)}
<path d="M${n(fullX + poleFront * fullScale)} 960 H310" fill="none" stroke="#64727b"/>
${text(300, 1510, 'No shortened handle or broken length.', 18, 'middle')}
${text(1080, 100, 'AXLE DETAIL - CROPPED, NOT EXPLODED', 23, 'middle')}
${text(1080, 135, 'Same scale in both axes; only ray ends and handle length are cropped.', 18, 'middle')}
<g fill="#fff">${layerTags}</g>
<g data-axle-detail="true" clip-path="url(#axle-crop)"><g data-view-scale="${detailScale}" transform="translate(910 525) scale(${detailScale})">${model}</g></g>
<path d="M650 205 H1310 M650 855 H1310" stroke="#64727b" stroke-dasharray="7 5"/>
${['S1', 'S2', 'S3'].map(id => {
  const [, range] = hardware.find(item => item[0] === id), x = detailX((range[0] + range[1]) / 2);
  return `<path d="M${n(x)} 441 V495" stroke="#263544"/>${text(n(x), 432, id, 17, 'middle')}`;
}).join('')}
${text(980, 897, 'Radial swept envelopes, not solid disks or a literal cut section.', 18, 'middle')}
${text(1080, 953, 'PLYWOOD LAYERS - REAR TO FRONT', 22, 'middle')}
${layerKey}
${text(650, 1245, 'BB1 / GB1: one centred bearing in each rotor core.', 20)}
${text(650, 1285, 'Four tan shim rings contact OUTER races only.', 20)}
${text(650, 1325, 'S1 / S2 / S3 contact INNER races only; all stay fixed.', 20)}
${text(650, 1365, 'Rear: N1 - W1 - HANDLE - W2. Front: W3 - C - BH.', 20)}
${text(650, 1405, 'M3 end envelopes: 4 mm rear / 3 mm front (dashed).', 20)}
${text(650, 1445, 'Accents turn with M. The C/D1-D3 relief does not rotate.', 20)}
${text(800, 1560, `Nominal ${mount.boltLengthUnderHeadMm} mm reversed bolt shown; journal fit, threads, nut engagement and carrier strength remain unverified.`, 19, 'middle')}
${text(800, 1600, 'Maximum cylindrical handle envelope. Lower taper is not modelled. Hardware profiles are illustrative; not a cut file.', 19, 'middle')}
</g>
<svg x="0" y="1640" width="1600" height="820" viewBox="0 0 1600 820" role="img">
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
</g></svg></svg>\n`;
}
