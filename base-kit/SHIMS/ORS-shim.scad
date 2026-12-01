// ORS-PETG-01. Print four separate identical rings. Units: mm.
// Not a replacement for the stationary metal sleeves or CAP1.
plywood_thickness = 3;
bearing_width = 6.98;
pocket_depth = 3 * plywood_thickness; // Replace with measured glued pocket depth if needed.
outer_race_boundary_diameter = 18.35;
bearing_outside_diameter = 21.94;
radial_shield_clearance = 0.1;
outside_diameter = 21.8;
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
