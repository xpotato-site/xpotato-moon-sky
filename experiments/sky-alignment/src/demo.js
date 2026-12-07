(() => {
  "use strict";
  const { guidance, moonCalibration, signedAzimuthDelta, wrapAzimuth } = window.SkyGuideGeometry;
  const root = document.querySelector(".sky-guide");
  const byId = id => root.querySelector("#" + id);
  // Synthetic angles and instrument bias, not an ephemeris or device readings.
  const moon = { azimuth: 150, altitude: 35 };
  const saturn = { azimuth: 156, altitude: 35 };
  const azimuth = byId("azimuth");
  const altitude = byId("altitude");
  const align = byId("align");
  let calibration = null;

  function sample() {
    return { azimuth: Number(azimuth.value), altitude: Number(altitude.value),
      reference: "true-north", stable: true };
  }

  // The chart has its own known sightline so centring the Moon is observable.
  function sightline(reading) {
    return { azimuth: wrapAzimuth(reading.azimuth + 4), altitude: reading.altitude - 2 };
  }

  function drawMarker(id, target, center) {
    // Schematic angular chart, 5° per grid interval, not a camera projection.
    const x = 180 + 7.2 * signedAzimuthDelta(center.azimuth, target.azimuth);
    const y = 86 - 7.2 * (target.altitude - center.altitude);
    const marker = byId(id);
    marker.setAttribute("transform", "translate(" + x + " " + y + ")");
    marker.setAttribute("visibility", x >= 0 && x <= 360 && y >= 0 && y <= 172 ? "visible" : "hidden");
  }

  function moonCentered(center) {
    return Math.abs(signedAzimuthDelta(center.azimuth, moon.azimuth)) < 0.5
      && Math.abs(center.altitude - moon.altitude) < 0.5;
  }

  function describe(degrees, negative, positive) {
    return degrees === 0 ? "差 0°" : (degrees < 0 ? negative : positive) + Math.abs(degrees) + "°";
  }

  function render() {
    const reading = sample();
    const center = sightline(reading);
    const { offset } = guidance(saturn, reading, calibration, null);
    byId("direction").textContent = describe(offset.azimuth, "左へ ", "右へ ") + " ／ "
      + describe(offset.altitude, "下へ ", "上へ ");
    byId("az-value").textContent = reading.azimuth + "°";
    byId("alt-value").textContent = reading.altitude + "°";
    drawMarker("sky-moon", moon, center);
    drawMarker("sky-saturn", saturn, center);
    align.disabled = !moonCentered(center);
    byId("alignment").textContent = calibration ? "月で方位・高度を補正済み。画角は未校正のため、方角のみ案内します。"
      : align.disabled ? "月を中央の十字に戻すと補正できます。初期位置は方位146°・高度37°です。"
      : "合成の月が中央にあります。ボタンを押すと方位と高度を一度に補正します。";
  }

  align.addEventListener("click", () => {
    const reading = sample();
    if (moonCentered(sightline(reading))) calibration = moonCalibration(moon, reading);
    render();
  });
  azimuth.addEventListener("input", render);
  altitude.addEventListener("input", render);
  render();
  byId("controls").hidden = false;
})();
