// CAP1 TPU 95A prototype: dimensions in millimetres.
// Retains on W3's OUTSIDE rim only. Never put plastic in the clamp stack.
// After edits, test the washer fit and repeat rotor-clearance checks.
cap_length = 19.198;
outside_diameter = 20.6;
cavity_diameter = 16.6;
throat_diameter = 15.2;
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
assert(cap_length - front_wall >= 15.698 + 1.49, "Insufficient nominal bolt-tip clearance.");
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
