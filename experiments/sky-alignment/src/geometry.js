// Azimuth increases clockwise from true north. Altitude increases above the horizon.
(function () {
  "use strict";

  function wrapAzimuth(degrees) {
    if (!Number.isFinite(degrees)) throw new RangeError("A finite angle is required");
    const remainder = degrees % 360;
    const wrapped = remainder < 0 ? remainder + 360 : remainder;
    return wrapped === 360 || remainder === 0 ? 0 : wrapped;
  }

  function signedAzimuthDelta(from, to) {
    const delta = wrapAzimuth(to) - wrapAzimuth(from);
    if (delta >= 180) return delta - 360;
    if (delta < -180) return delta + 360;
    return delta;
  }

  function validPoint(point) {
    return point && Number.isFinite(point.azimuth) && Number.isFinite(point.altitude)
      && Math.abs(point.altitude) <= 90;
  }

  function usableSample(sample) {
    return validPoint(sample) && sample.reference === "true-north" && sample.stable === true;
  }

  function moonCalibration(moon, centeredSample) {
    if (!validPoint(moon) || !usableSample(centeredSample)) return null;
    return {
      azimuthOffset: signedAzimuthDelta(centeredSample.azimuth, moon.azimuth),
      altitudeOffset: moon.altitude - centeredSample.altitude
    };
  }

  function guidance(target, sample, calibration, fieldOfView) {
    if (!validPoint(target)) throw new RangeError("A valid target is required");
    // The absolute target remains available on a manual chart without any sensor.
    const fallback = {
      target: { azimuth: wrapAzimuth(target.azimuth), altitude: target.altitude },
      mode: "direction-only", reason: "orientation", offset: null
    };
    if (!usableSample(sample)) return fallback;
    const calibrated = Number.isFinite(calibration?.azimuthOffset)
      && Number.isFinite(calibration?.altitudeOffset);
    const azimuth = sample.azimuth + (calibrated ? calibration.azimuthOffset : 0);
    const altitude = sample.altitude + (calibrated ? calibration.altitudeOffset : 0);
    if (!validPoint({ azimuth, altitude })) return fallback;
    const offset = {
      azimuth: signedAzimuthDelta(azimuth, target.azimuth), altitude: target.altitude - altitude
    };
    if (!calibrated) return { ...fallback, reason: "moon-alignment", offset };
    const validFov = fieldOfView?.calibrated === true && [fieldOfView.horizontal, fieldOfView.vertical]
      .every(angle => Number.isFinite(angle) && angle > 0 && angle < 180);
    if (!validFov) return { ...fallback, reason: "field-of-view", offset };
    return { ...fallback, mode: "projection-eligible", reason: null, offset };
  }

  // Continuous coordinates measured from each image's top-left edge.
  function centeredCover(imageWidth, imageHeight, viewWidth, viewHeight, x, y) {
    if (![imageWidth, imageHeight, viewWidth, viewHeight].every(n => Number.isFinite(n) && n > 0)
        || ![x, y].every(Number.isFinite)) throw new RangeError("Invalid image or view geometry");
    const scale = Math.max(viewWidth / imageWidth, viewHeight / imageHeight);
    return {
      x: (x - imageWidth / 2) * scale + viewWidth / 2,
      y: (y - imageHeight / 2) * scale + viewHeight / 2
    };
  }

  const geometry = { wrapAzimuth, signedAzimuthDelta, moonCalibration, guidance, centeredCover };
  if (typeof module === "object" && module.exports) module.exports = geometry;
  else window.SkyGuideGeometry = Object.freeze(geometry);
})();
