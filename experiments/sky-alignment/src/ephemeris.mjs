import { airlessHorizontal } from "../../../src/sky.mjs";

const radians = Math.PI / 180;

export function moonSaturn(A, date, loc, elevationMeters) {
  const moon = airlessHorizontal(A, "Moon", date, loc, elevationMeters);
  const saturn = airlessHorizontal(A, "Saturn", date, loc, elevationMeters);
  const halfChordSquared =
    Math.sin(((saturn.alt - moon.alt) * radians) / 2) ** 2 +
    Math.cos(moon.alt * radians) *
      Math.cos(saturn.alt * radians) *
      Math.sin(((saturn.az - moon.az) * radians) / 2) ** 2;
  const separation =
    (2 * Math.asin(Math.sqrt(Math.min(1, halfChordSquared)))) / radians;
  return { moon, saturn, separation };
}
