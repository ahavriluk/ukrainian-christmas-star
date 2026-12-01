# Ukrainian Christmas Star

A 550 mm Ukrainian Christmas star designed for laser-cut nominal 3 mm birch plywood: two independently rotating eight-ray stars, a stationary layered Bethlehem-star centre, and a deep-blue / gold / baby-blue finish.

**Prototype status:** the digital geometry has validation checks. Physical cutting, hardware fit, strength, bell clearance and durability have not been verified. This is not a load-rated or motorized design.

![Current paint scheme with 3 mm-wide gold outer face borders](christmas-star-colour-scheme/colour-scheme.png)

## Start here

Download or clone the repository, then open [START-HERE.html](START-HERE.html) locally for the guides and interactive colour preview. GitHub displays HTML as source; download the files to use the interactive guides.

### Cut these files only

Cut each of the **seven SVGs in [laser-current](laser-current)** once. All use a **498 x 304.8 mm** canvas and nominal **3 mm plywood**. There are **38 plywood pieces and 283 closed cut contours**, with no cutting coupon.

| Sheet | Contents |
| --- | --- |
| [01](laser-current/sheet-01-rays.svg) | B1-B4, G1-G2, BT1, BT2 |
| [02](laser-current/sheet-02-rays.svg) | B5-B8, G3-G4, GT1 |
| [03](laser-current/sheet-03-gold-rays.svg) | G5-G8 |
| [04](laser-current/sheet-04-blue-back-and-gold-center.svg) | H2 and C2; original engraved M omitted |
| [05](laser-current/sheet-05-blue-front-and-infill.svg) | H1 and C1 |
| [06](laser-current/sheet-06-gold-window-plates.svg) | F and GH |
| [07](laser-current/sheet-07-bethlehem-centre.svg) | Revised M, carrier C, D1-D3, MS1-MS8 |

[Manifest and file checksums](laser-current/manifest.json).

Import SVGs in **millimetres, 100%, 1:1**, without automatic resizing. Red `#ff0000` is through-cut; blue `#0000ff` is line engraving. Engrave first, internal openings second, outlines last. Stroke widths are not power settings or kerf allowances. There is no kerf compensation. Verify dimensions in the actual laser software; do not send a preview or paint-board SVG to the cutter.

The layouts fit the intended approximately 498 x 319 mm machine area. A nominal 12 x 20 inch sheet is 304.8 x 508 mm, but usable material and machine origins must be measured. Nominal 1/8 inch is **3.175 mm**, not 3 mm: measure the actual stock before accepting the bearing-pocket, shim and centre-stack dimensions.

**Do not also cut the sheets in the source folders.** Sheet 07 already includes the centre-only kit. Sheet 04 deliberately removes the old engraved medallion. The optional base calibration coupon is retained only with the mechanical baseline, not included in the current production set.

## Assembly: what stays fixed and what rotates

- Each rotor has its own bearing and four M3 fasteners. Never glue or bolt the blue rotor to the gold rotor.
- **M rotates with the gold-ray rotor.** It remains a bearing retainer with a round 18 mm opening and four 3.4 mm mounting holes on a 50 mm square. Only its circular border is engraved. Eight separate 8 mm stars are glued to M.
- **C and D1/D2/D3 remain stationary**, independent of M. Carrier C is 24 mm across with a **7.7 mm round hole**. D1 and D2 have **12.8 mm across-flats hex pockets**; D3 is solid. C plus the three star tiers total 12 mm at 3 mm stock.
- This centre uses the bolt **head at the front and locking nut at the rear**. Retain the three stationary metal inner-race sleeves S1/S2/S3. Do not replace them with printed outer-race shims.
- Current clamp path: **head - C - W3 - S3 - gold inner race - S2 - blue inner race - S1 - W2 - handle - W1 - rear locking nut**. No glue connects the fixed relief to M. CAP1 is for the alternative original front-nut arrangement, **not this centre**.

Read the [current assembly guide](base-kit/START-HERE.html) and [centre assembly details](bethlehem-star-laser-kit/START-HERE.html). The complete front and side views include the **full nominal 1447.8 mm (57 inch) handle**, with the axle 40 mm below its untapered mounting end. The handle is not shortened or vertically compressed. The side view shows both full rotor envelopes and a separately enlarged ten-layer axle stack; the star face and front relief have separate close-ups. The handle's lower taper is not modelled. Old front-nut/CAP1 and engraved-M drawings are linked only inside the guide's closed legacy section, not shown as the current design.

**Hardware compatibility:** the centre openings have no added fit allowance. A generic M8 bolt may have an 8 mm shank and a 13 mm head and therefore may not fit the specified 7.7 mm hole / 12.8 mm pockets. Match the actual measured bolt, smooth bearing-journal surfaces, head height, length and rear nut engagement to the design; do not force hardware into plywood. The nominal 6 mm hex cavity assumes a 5.5 mm head. These dimensions and the new plywood carrier's clamp-load path require physical verification.

### Mechanical references and CAD

- [Bearing/core alignment](base-kit/bearing-fit-01-core-alignment.svg)
- [Bearing and equal shims](base-kit/bearing-fit-02-bearing-and-shims.svg)
- [Outer-race versus inner-race contact zones](base-kit/bearing-fit-03-contact-zones.svg)
- [Three stationary metal sleeves](base-kit/bearing-fit-04-stationary-sleeves.svg)
- [Complete front assembly, including the full handle](christmas-star-colour-scheme/assembly-overview.svg)
- [Complete side assembly, enlarged axle and Bethlehem-centre section](base-kit/current-assembly-side.svg)
- [PETG outer-race shim guide](base-kit/SHIMS/START-HERE.html), [editable OpenSCAD](base-kit/SHIMS/ORS-shim.scad), [single-shim STL](base-kit/SHIMS/ORS-shim.stl) (four required)
- [CAP1 CAD/reference](base-kit/CAP1/START-HERE.html), for the original front-nut alternative only
- [Small-star glue-placement reference](bethlehem-star-laser-kit/GLUE-PLACEMENT-reference.svg) (print at 100%; not a toolpath)

## Paint scheme

| Colour | Faces |
| --- | --- |
| Deep blue `#12375C` | B1-B8, H1/H2, C1, BT1/BT2, M and handle |
| Gold `#D4AF37` | G1-G8, D1/D3, MS1-MS8 and circular border on M |
| Baby blue `#A9D6ED` | F, GH, C2, GT1 and D2 |

Blue plywood faces have a **3 mm-wide gold band measured inward from their outside outlines**, plus gold outer sidewalls. **Do not add gold borders around cutouts or the window ring's inner edge.** Decorative cutout walls follow their face colour. The handle stays deep blue.

Keep bearing fits, hex pockets, bolt/screw holes, threads, bonding lands and clamped contact surfaces unpainted. Screen colours are visual references, not paint-brand or metallic-reflectance specifications.

[Paint board SVG](christmas-star-colour-scheme/colour-scheme.svg) | [Interactive paint guide](christmas-star-colour-scheme/START-HERE.html)

## Optional bells

See [bell attachment notes](docs/bell-attachment.md). The latest proposal uses a short gold-coloured cable tie through the existing tip hole and beneath the bell's stamped bridge, with its locking head behind the plywood. **No bell-specific clip CAD or validated bell-clearance model is included.** The previous image concepts were illustrative, not fabrication drawings.

## Regenerate and validate

Requires Node.js 20 or newer. There are no npm dependencies and no installation step.

```powershell
npm run build
npm test
```

The build regenerates the **published nominal 3 mm baseline**, the printable CAD/STLs, centre kit, paint SVG/HTML and consolidated cutting set, and checks their geometry. It does **not** rerender the PNGs; these are committed reference renders of the current nominal design. Changing material/hardware parameters requires reviewing all dependent geometry, not only rerunning a source generator in isolation.

Tests check that every required piece appears once, original M artwork is removed without altering other toolpaths, current outputs match their sources, and the paint border uses a 6 mm stroke clipped inward to produce a 3 mm-wide outside band.

### Physical checks still required

Dry-fit before paint/glue. Check shims contact outer races only and sleeves contact inner races only. Verify clamp force, bearing retention, head/nut engagement, plywood compression, warping and relief stiffness. After assembly, hold each rotor still while turning the other through a full turn in both directions. Check every relative angle, including bell/tie movement, for contact with the other rotor, fixed relief, hardware and handle. Do not force a binding rotor or leave fasteners loose to hide binding. Use a supervised, machine-appropriate cutting procedure and suitable support for small parts.

## Design provenance

This is an original traditional-style geometric/botanical design developed from visual inspiration, not a tracing of commercial floral artwork. No commercial reference photographs, product advertising images, credentials, chat transcripts or earlier experimental face designs are included.
