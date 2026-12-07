"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { wrapAzimuth, signedAzimuthDelta, moonCalibration, guidance, centeredCover } =
  require("../src/geometry.js");

const moon = { azimuth: 2, altitude: 35 };
const sample = { azimuth: 358, altitude: 37, reference: "true-north", stable: true };
const calibration = moonCalibration(moon, sample);
const fov = { calibrated: true, horizontal: 65, vertical: 85 };

test("方位を [0, 360) に戻し、北をまたぐ最短の符号付き差を返す", () => {
  for (const [input, expected] of [[-721, 359], [-360, 0], [-1e-14, 0], [360, 0], [721, 1]]) {
    assert.equal(wrapAzimuth(input), expected);
  }
  assert.equal(signedAzimuthDelta(358, 2), 4);
  assert.equal(signedAzimuthDelta(2, 358), -4);
  assert.equal(signedAzimuthDelta(0, 180), -180);
  assert.throws(() => wrapAzimuth(NaN), RangeError);
});

test("±180 度の隣接値を丸めず、ちょうど反対の方位は -180 度にそろえる", () => {
  const step = 2 ** -45; // Spacing between adjacent doubles at 180 degrees.
  const below = 180 - step;
  const above = 180 + step;
  assert.equal(signedAzimuthDelta(0, below), below);
  assert.equal(signedAzimuthDelta(0, above), -below);
  assert.equal(signedAzimuthDelta(below, 0), -below);
  assert.equal(signedAzimuthDelta(above, 0), below);
  assert.equal(signedAzimuthDelta(180, 0), -180);
  assert.equal(signedAzimuthDelta(-722, 722), 4);
  assert.equal(signedAzimuthDelta(722, -722), -4);
});

test("月を中央にした一回の読みで両軸を補正し、移動後も差分を保つ", () => {
  assert.deepEqual(calibration, { azimuthOffset: 4, altitudeOffset: -2 });
  assert.deepEqual(guidance(moon, sample, calibration, fov).offset, { azimuth: 0, altitude: 0 });
  const moved = { ...sample, azimuth: 3, altitude: 34 };
  const result = guidance(moon, moved, calibration, fov);
  assert.equal(result.mode, "projection-eligible");
  assert.deepEqual(result.offset, { azimuth: -5, altitude: 3 });
});

test("月合わせだけでは画角を確定しない。未知・異常画角では方角のみ", () => {
  assert.equal(guidance(moon, sample, null, fov).reason, "moon-alignment");
  for (const unknown of [null, { ...fov, calibrated: false }, { ...fov, vertical: 180 },
    { ...fov, horizontal: NaN }]) {
    const result = guidance(moon, sample, calibration, unknown);
    assert.equal(result.mode, "direction-only");
    assert.equal(result.reason, "field-of-view");
    assert.deepEqual(result.offset, { azimuth: 0, altitude: 0 });
  }
});

test("磁気方位・不安定・姿勢欠測時は絶対方角だけを示し、再補正しない", () => {
  for (const unusable of [null, { ...sample, reference: "magnetic" }, { ...sample, stable: false },
    { ...sample, altitude: null }, { ...sample, altitude: 91 }]) {
    assert.equal(moonCalibration(moon, unusable), null);
    const result = guidance(moon, unusable, calibration, fov);
    assert.equal(result.mode, "direction-only");
    assert.equal(result.offset, null);
    assert.deepEqual(result.target, moon);
  }
});

test("中央 cover は向き・切り落としを反映し、画面外の点を端に丸めない", () => {
  assert.deepEqual(centeredCover(1080, 1920, 390, 844, 270, 960), { x: 76.3125, y: 422 });
  assert.deepEqual(centeredCover(1080, 1920, 390, 844, 540, 960), { x: 195, y: 422 });
  assert.ok(centeredCover(1080, 1920, 390, 844, 0, 0).x < 0);
  assert.deepEqual(centeredCover(100, 200, 200, 100, 25, 75), { x: 50, y: 0 });
  assert.throws(() => centeredCover(1080, 0, 390, 844, 0, 0), RangeError);
});
