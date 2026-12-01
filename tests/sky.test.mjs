import { test } from "node:test";
import assert from "node:assert/strict";
import * as A from "astronomy-engine";
import {
  moon,
  jst,
  fmt,
  coords,
  nextQuarter,
  curve,
  illuminationPath,
  compassReading,
} from "../src/sky.mjs";
const tokyo = coords(35.6581, 139.7414);
test("JST explicit, independent of device timezone", () => {
  assert.equal(
    jst("2026-12-02T03:10").toISOString(),
    "2026-12-01T18:10:00.000Z",
  );
  for (const t of [
    "2026-02-29T10:00",
    "2026-12-02T24:00",
    "2099-13-01T00:00",
    "",
  ])
    assert.throws(() => jst(t));
  assert.equal(fmt(jst("2024-02-29T00:00")), "2024-02-29T00:00");
});
test("strict nonempty latitude/longitude and signs incl zero", () => {
  for (const a of [
    ["", 1],
    [1, " "],
    [1, 181],
    [91, 1],
    [NaN, 0],
    [1, null],
  ])
    assert.throws(() => coords(...a));
  assert.deepEqual(coords("0", "-180"), { lat: 0, lon: -180 });
});
const milestones = [
  ["2026-12-01T15:09", "下弦", 270],
  ["2026-12-09T09:52", "新月", 0],
  ["2026-12-17T14:43", "上弦", 90],
  ["2026-12-24T10:28", "満月", 180],
];
for (const [s, n, angle] of milestones)
  test("NAOJ JST reference: " + s + " " + n, () => {
    const d = jst(s),
      next = nextQuarter(A, new Date(+d - 12 * 3600000)),
      m = moon(A, d, tokyo);
    assert.equal(next.name, n);
    assert.ok(Math.abs(next.at - d) < 90000);
    assert.ok(Math.abs(((m.phase - angle + 540) % 360) - 180) < 0.02);
    assert.ok(m.frac >= 0 && m.frac <= 1);
  });
test("NAOJ Tokyo 2026 Dec 2 transit and setting azimuth", () => {
  const h = moon(A, jst("2026-12-02T06:09"), tokyo);
  assert.ok(Math.abs(h.alt - 56.9) < 0.1);
  assert.ok(Math.abs(h.az - 180) < 0.3);
  assert.equal(h.direction, "南");
  const s = moon(A, jst("2026-12-02T12:22"), tokyo);
  assert.ok(Math.abs(s.az - 271.6) < 0.2);
  assert.ok(s.alt < 0 && s.alt > -0.9);
});
test("site-dependent horizon, constant geocentric phase", () => {
  const t = jst("2026-12-02T06:09");
  const m = moon(A, t, tokyo),
    n = moon(A, t, coords(-35.6581, -40.2586));
  assert.ok(n.alt < 0 && m.alt > 0);
  assert.equal(m.frac, n.frac);
  assert.equal(m.symbol, "Leo");
});
test("chart contains selected time once and both ends", () => {
  const t = jst("2026-12-02T00:00"),
    samples = curve(A, t, tokyo);
  assert.equal(samples.length, 49);
  assert.equal(samples[12].t.toISOString(), t.toISOString());
  assert.equal(samples[48].t - samples[0].t, 86400000);
});
test("phase illustration area follows illuminated fraction", () => {
  for (const f of [0, 0.1, 0.5, 0.9, 1])
    for (const wax of [true, false]) {
      const coords = [
        ...illuminationPath(f, wax).matchAll(/[ML]([\d.]+) ([\d.]+)/g),
      ].map((m) => [+m[1], +m[2]]);
      let area = 0;
      for (let i = 0; i < coords.length; i++) {
        const a = coords[i],
          b = coords[(i + 1) % coords.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      assert.ok(Math.abs(Math.abs(area) / 2 / (Math.PI * 39 ** 2) - f) < 0.002);
    }
});
test("compass admits only level, north-referenced portrait readings", () => {
  const e = { beta: 0, gamma: 0, alpha: 90 };
  assert.equal(compassReading(e), null);
  assert.equal(compassReading({ ...e, absolute: true }).degrees, 270);
  assert.equal(
    compassReading({ ...e, webkitCompassHeading: 42, webkitCompassAccuracy: 5 })
      .degrees,
    42,
  );
  assert.equal(
    compassReading({
      ...e,
      webkitCompassHeading: 42,
      webkitCompassAccuracy: -1,
    }),
    null,
  );
  assert.equal(compassReading({ ...e, absolute: true }, 90), null);
  assert.equal(compassReading({ ...e, beta: 40, absolute: true }), null);
});
