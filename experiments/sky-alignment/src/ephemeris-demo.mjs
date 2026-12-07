import { cities } from "../../../src/sky.mjs";
import { moonSaturn } from "./ephemeris.mjs";

const [, lat, lon] = cities.tokyo;
const tokyo = { lat, lon };
const presets = {
  evening: { loc: tokyo, time: "2026-12-18T09:30:00Z" },
  horizon: { loc: tokyo, time: "2026-12-18T15:30:00Z" },
  north: { loc: { lat: -35, lon: 0 }, time: "2026-12-18T18:52:00Z" },
};
const byId = (id) => document.getElementById(id);
const observation = byId("observation");
const { signedAzimuthDelta } = window.SkyGuideGeometry;
const degrees = (value) => `${value.toFixed(2)}°`;

function render() {
  const { loc, time } = presets[observation.value];
  const { moon, saturn, separation } = moonSaturn(
    window.Astronomy,
    new Date(time),
    loc,
    0,
  );
  byId("site").textContent =
    `2026年12月18日 · 緯度 ${loc.lat}°、経度 ${loc.lon}°（北・東が正）`;
  byId("separation").textContent = `離角 ${degrees(separation)}`;
  byId("moon-direction").textContent =
    `月　方位角 ${degrees(moon.az)}、高度 ${degrees(moon.alt)}`;
  byId("saturn-direction").textContent =
    `土星　方位角 ${degrees(saturn.az)}、高度 ${degrees(saturn.alt)}`;

  const centerAltitude = (moon.alt + saturn.alt) / 2;
  const azimuthDelta = signedAzimuthDelta(moon.az, saturn.az);
  const scale = 10; // SVG units per degree on each axis for these presets.
  const y = (altitude) => 86 - (altitude - centerAltitude) * scale;
  byId("ephemeris-moon").setAttribute(
    "transform",
    `translate(${180 - (azimuthDelta * scale) / 2} ${y(moon.alt)})`,
  );
  byId("ephemeris-saturn").setAttribute(
    "transform",
    `translate(${180 + (azimuthDelta * scale) / 2} ${y(saturn.alt)})`,
  );
  const horizon = byId("geometric-horizon");
  horizon.setAttribute("y1", y(0));
  horizon.setAttribute("y2", y(0));
  byId("ephemeris").hidden = false;
}

observation.addEventListener("change", render);
render();
