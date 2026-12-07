const hours = 3600000,
  day = 24 * hours;
export const cities = {
  tokyo: ["東京", 35.6581, 139.7414],
  sapporo: ["札幌", 43.06, 141.35],
  sendai: ["仙台", 38.27, 140.87],
  osaka: ["大阪", 34.69, 135.5],
  fukuoka: ["福岡", 33.59, 130.4],
  naha: ["那覇", 26.21, 127.68],
};
const constellations = {
  Ari: "おひつじ",
  Tau: "おうし",
  Gem: "ふたご",
  Cnc: "かに",
  Leo: "しし",
  Vir: "おとめ",
  Lib: "てんびん",
  Sco: "さそり",
  Oph: "へびつかい",
  Sgr: "いて",
  Cap: "やぎ",
  Aqr: "みずがめ",
  Psc: "うお",
  Cet: "くじら",
  Ori: "オリオン",
  Aur: "ぎょしゃ",
  Sex: "ろくぶんぎ",
  Crv: "からす",
};
const phases = ["新月", "上弦", "満月", "下弦"];
export const fmt = (dt) =>
  new Date(dt.getTime() + 9 * hours).toISOString().slice(0, 16);
export function jst(s) {
  if (!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(s))
    throw Error("2000〜2099年の日時を選んでください。");
  const t = new Date(s + ":00+09:00");
  if (!Number.isFinite(t.getTime()) || fmt(t) !== s)
    throw Error("日付と時刻を確認してください。");
  return t;
}
export function coords(lati, longi) {
  if ([lati, longi].some((x) => x == null || String(x).trim() === ""))
    throw Error("緯度と経度を入力してください。");
  const lat = Number(lati),
    lon = Number(longi);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    throw Error("緯度は−90〜90、経度は−180〜180で入力してください。");
  return { lat, lon };
}
export function horizontal(A, date, loc) {
  return airlessHorizontal(A, "Moon", date, loc, 0);
}
export function airlessHorizontal(A, body, date, loc, elevationMeters) {
  const o = new A.Observer(loc.lat, loc.lon, elevationMeters);
  // Topocentric equator of date with aberration, then horizon without refraction.
  const e = A.Equator(body, date, o, true, true);
  const h = A.Horizon(date, o, e.ra, e.dec);
  return { alt: h.altitude, az: h.azimuth };
}
export function moon(A, date, loc) {
  const { alt, az } = horizontal(A, date, loc),
    o = new A.Observer(loc.lat, loc.lon, 0),
    ic = A.Equator("Moon", date, o, false, true),
    c = A.Constellation(ic.ra, ic.dec),
    phase = A.MoonPhase(date),
    frac = A.Illumination("Moon", date).phase_fraction;
  const near =
    phase < 1 || phase >= 359
      ? "新月ごろ"
      : phase < 89
        ? "満ちていく月"
        : phase <= 91
          ? "上弦ごろ"
          : phase < 179
            ? "満ちていく月"
            : phase <= 181
              ? "満月ごろ"
              : phase < 269
                ? "欠けていく月"
                : phase <= 271
                  ? "下弦ごろ"
                  : "欠けていく月";
  return {
    alt,
    az,
    phase,
    frac,
    label: near,
    constellation: constellations[c.symbol]
      ? constellations[c.symbol] + "座"
      : c.name,
    symbol: c.symbol,
    direction: ["北", "北東", "東", "南東", "南", "南西", "西", "北西"][
      Math.floor((az + 22.5) / 45) % 8
    ],
  };
}
export function nextQuarter(A, date) {
  const q = A.SearchMoonQuarter(date);
  return { at: q.time.date, name: phases[q.quarter] };
}
export function curve(A, date, loc) {
  const start = date.getTime() - 6 * hours;
  return Array.from({ length: 49 }, (_, i) => {
    const t = new Date(start + (i * hours) / 2);
    return { t, alt: horizontal(A, t, loc).alt };
  });
}
export function illuminationPath(frac, waxing = true) {
  const r = 39,
    c = 48;
  const edge = [];
  const k = 1 - 2 * Math.max(0, Math.min(1, frac)),
    dir = waxing ? 1 : -1;
  const point = (x, y) => (c + x).toFixed(2) + " " + (c + y).toFixed(2);
  for (let i = 0; i <= 48; i++) {
    const a = -Math.PI / 2 + (Math.PI * i) / 48;
    edge.push(point(dir * r * Math.cos(a), r * Math.sin(a)));
  }
  for (let i = 48; i >= 0; i--) {
    const a = -Math.PI / 2 + (Math.PI * i) / 48;
    edge.push(point(dir * k * r * Math.cos(a), r * Math.sin(a)));
  }
  return "M" + edge.join(" L") + " Z";
}
export function compassReading(e, screenAngle = 0) {
  if (Math.abs(screenAngle % 360) > 0) return null; // portrait only: no incorrect landscape adjustment
  if (
    !Number.isFinite(e.beta) ||
    !Number.isFinite(e.gamma) ||
    Math.abs(e.beta) > 25 ||
    Math.abs(e.gamma) > 25
  )
    return null;
  if (
    Number.isFinite(e.webkitCompassHeading) &&
    e.webkitCompassHeading >= 0 &&
    e.webkitCompassHeading < 360 &&
    !(
      Number.isFinite(e.webkitCompassAccuracy) &&
      (e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 35)
    )
  )
    return { degrees: e.webkitCompassHeading, label: "端末コンパス" };
  if (e.absolute === true && Number.isFinite(e.alpha))
    return { degrees: (360 - e.alpha + 360) % 360, label: "絶対方位センサー" };
  return null;
}
