// Smoke tests for Lantern Skies world logic: `node test/world.test.mjs`
import assert from 'node:assert';
import { COURSES, RUNWAY, buildCourse, terrainHeight, medalFor, wrapAngle } from '../game/src/world.js';

assert.equal(COURSES.length, 3, 'three courses');
for (const course of COURSES) {
  const built = buildCourse(course);
  assert.equal(built.rings.length, 11, `${course.name} has 11 rings`);
  assert.ok(built.lanterns.length >= 18, `${course.name} lanterns`);
  assert.ok(built.houses.length > 20, `${course.name} village`);
  for (const ring of built.rings) {
    const ground = terrainHeight(ring.x, ring.z, course);
    assert.ok(ring.y > ground + 40, `${course.name} ring ${ring.index} clears terrain (${ring.y} vs ${ground})`);
    assert.ok(ring.r >= 36 && ring.r <= 46, 'ring radius sane');
  }
  const startGround = terrainHeight(course.start.x, course.start.z, course);
  assert.ok(course.start.y > startGround + 80, `${course.name} start airborne`);
}
// Runway plateau is flat at field elevation.
for (const [x, z] of [[0, 900], [-20, 600], [20, 1200], [0, 540]]) {
  const h = terrainHeight(x, z, COURSES[0]);
  assert.ok(Math.abs(h - RUNWAY.elev) < 14, `runway flat at ${x},${z}: ${h}`);
}
// River channel sits below the ridges.
assert.ok(terrainHeight(0, -400, COURSES[0]) < terrainHeight(1800, -400, COURSES[0]));
assert.equal(medalFor(9000, 120, 150, 11, 11, 92), 'GOLD LANTERN');
assert.equal(medalFor(5000, 200, 150, 10, 11, 70), 'SILVER LANTERN');
assert.ok(Math.abs(wrapAngle(Math.PI * 3)) <= Math.PI);
console.log('world tests passed: 3 courses, rings clear terrain, runway flat, medals sane');
