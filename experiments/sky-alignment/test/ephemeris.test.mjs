import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { cities } from "../../../src/sky.mjs";
import { moonSaturn } from "../src/ephemeris.mjs";
import geometry from "../src/geometry.js";

const { cases } = JSON.parse(
  readFileSync(new URL("./fixtures/horizons.json", import.meta.url), "utf8"),
);
const vendor = new URL(
  "../../../src/vendor/astronomy.browser.min.js",
  import.meta.url,
);
// Load the browser build with no CommonJS loader. Share Date with the caller.
const browser = { Date };
runInNewContext(readFileSync(vendor, "utf8"), browser, {
  filename: vendor.pathname,
});
const { Astronomy } = browser;
const { signedAzimuthDelta } = geometry;
const radians = Math.PI / 180;
const limit = 0.2;

function horizonFromRow(row) {
  const [, , , azimuth, altitude] = row.split(",");
  return { az: parseFloat(azimuth), alt: parseFloat(altitude) };
}

// Reference separation uses the spherical law of cosines on the raw JPL angles.
function referenceSeparation(moon, saturn) {
  const a = moon.alt * radians;
  const b = saturn.alt * radians;
  const azimuthDelta = (saturn.az - moon.az) * radians;
  return (
    Math.acos(
      Math.sin(a) * Math.sin(b) +
        Math.cos(a) * Math.cos(b) * Math.cos(azimuthDelta),
    ) / radians
  );
}

for (const { name, utc, observer, moon: moonRow, saturn: saturnRow } of cases) {
  test(`Horizons AIRLESS: ${name} at ${utc}`, (t) => {
    const moon = horizonFromRow(moonRow.row);
    const saturn = horizonFromRow(saturnRow.row);
    const expectedSeparation = referenceSeparation(moon, saturn);
    const actual = moonSaturn(
      Astronomy,
      new Date(utc),
      observer,
      observer.elevationMeters,
    );
    const errors = {
      "Moon azimuth": Math.abs(signedAzimuthDelta(moon.az, actual.moon.az)),
      "Moon altitude": Math.abs(actual.moon.alt - moon.alt),
      "Saturn azimuth": Math.abs(
        signedAzimuthDelta(saturn.az, actual.saturn.az),
      ),
      "Saturn altitude": Math.abs(actual.saturn.alt - saturn.alt),
      separation: Math.abs(actual.separation - expectedSeparation),
    };
    for (const [quantity, error] of Object.entries(errors)) {
      t.diagnostic(`${quantity} Δ ${error.toFixed(6)}°`);
      assert.ok(error <= limit, `${quantity}: ${error}° exceeds ${limit}°`);
    }

    if (name.startsWith("tokyo")) {
      assert.deepEqual([observer.lat, observer.lon], cities.tokyo.slice(1));
    }
    if (name === "tokyo-horizon") {
      assert.ok(actual.saturn.alt < 0);
    }
    if (name === "south-north") {
      assert.ok(actual.moon.az < 10 && actual.saturn.az > 350);
      const delta = signedAzimuthDelta(actual.moon.az, actual.saturn.az);
      assert.ok(
        delta < 0 && delta > -10,
        `Expected Saturn just west of the Moon, got ${delta}°`,
      );
      assert.ok(Math.abs(delta - (saturn.az - moon.az - 360)) <= limit);
    }
    t.diagnostic(
      `Separation ${actual.separation.toFixed(6)}° (Horizons ${expectedSeparation.toFixed(6)}°)`,
    );
  });
}
