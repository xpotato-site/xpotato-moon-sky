import {
  cities,
  jst,
  fmt,
  coords,
  moon,
  nextQuarter,
  curve,
  illuminationPath,
  compassReading,
} from "./sky.mjs";
const $ = (id) => document.getElementById(id),
  A = globalThis.Astronomy;
let active = false,
  pending = false,
  compassTimer,
  geoToken = 0,
  compassToken = 0;
$("time").value = fmt(new Date());
$("lat").value = String(cities.tokyo[1]);
$("lon").value = String(cities.tokyo[2]);
const put = (id, s) => {
  $(id).textContent = s;
};
function draw() {
  try {
    const date = jst($("time").value),
      city = cities[$("city").value],
      loc = city
        ? coords(city[1], city[2])
        : coords($("lat").value, $("lon").value);
    const m = moon(A, date, loc),
      q = nextQuarter(A, date),
      series = curve(A, date, loc);
    $("results").hidden = false;
    put("error", "");
    const place = city?.[0] ?? `緯度 ${Number($("lat").value)}°　経度 ${Number($("lon").value)}°`;
    put("context", place + "\n" + fmt(date).replace("T", " ") + " JST");
    put("heading", m.alt >= 0 ? m.direction + "の空" : "地平線の下");
    put(
      "above",
      m.alt >= 0
        ? "月の中心は地平線より上です。"
        : "月の中心は " + m.direction + " 側の地平線より下です。",
    );
    put("az", m.az.toFixed(1) + "°");
    put("alt", m.alt.toFixed(1) + "°");
    put("phase", m.label);
    put("frac", "照明率 " + (100 * m.frac).toFixed(1) + "%");
    $("light").setAttribute("d", illuminationPath(m.frac, m.phase < 180));
    put("backdrop", "月の背景：" + m.constellation + "（" + m.symbol + "）");
    put(
      "upcoming",
      "次の" + q.name + "：" + fmt(q.at).replace("T", " ") + " JST",
    );
    const y = (a) => (75 - (a * 75) / 90).toFixed(3);
    $("track").setAttribute(
      "d",
      series
        .map((f, i) => (i ? "L" : "M") + 12.5 * i + " " + y(f.alt))
        .join(" "),
    );
    $("point").setAttribute("cx", "150");
    $("point").setAttribute("cy", y(m.alt));
    put("from", fmt(series[0].t).slice(5).replace("T", " "));
    put("to", fmt(series.at(-1).t).slice(5).replace("T", " "));
    const highest = series.reduce((a, b) => (a.alt > b.alt ? a : b));
    put(
      "chartDescription",
      "月の高度。選択時刻は" +
        m.alt.toFixed(1) +
        "度。30分刻みで最も高いのは" +
        fmt(highest.t).slice(5).replace("T", " ") +
        "の約" +
        Math.round(highest.alt) +
        "度。",
    );
  } catch (e) {
    $("results").hidden = true;
    put(
      "error",
      A
        ? e instanceof Error
          ? e.message
          : "入力を確認してください。"
        : "計算機能を読み込めません。ページを開き直してください。",
    );
  }
}
const GEO_WAIT_TIMEOUT_MS = 15000;
let geoWaitTimer = null;

function cancelGeo(message = "") {
  geoToken++;
  if (geoWaitTimer !== null) {
    clearTimeout(geoWaitTimer);
    geoWaitTimer = null;
  }
  $("gps").disabled = false;
  put("gps", "現在地を使う");
  put("locStatus", message);
}
$("city").addEventListener("change", () => {
  cancelGeo();
  $("manual").hidden = $("city").value !== "manual";
  $("manual-open").setAttribute("aria-expanded", String(!$("manual").hidden));
  draw();
});
$("manual-open").onclick = () => {
  $("city").value = "manual";
  $("city").dispatchEvent(new Event("change", { bubbles: true }));
  $("lat").focus({ preventScroll: true });
};
for (const id of ["lat", "lon"])
  $(id).addEventListener("input", () => {
    cancelGeo();
    draw();
  });
$("time").addEventListener("input", draw);
$("now").onclick = () => {
  $("time").value = fmt(new Date());
  draw();
};
function shift(s) {
  try {
    const d = jst($("time").value);
    $("time").value = fmt(new Date(d.getTime() + s * 3600000));
  } catch {}
  draw();
}
$("prev").onclick = () => shift(-1);
$("next").onclick = () => shift(1);
$("gps").onclick = () => {
  if (geoWaitTimer !== null) {
    cancelGeo("現在地の待機を終了しました。");
    return;
  }
  if (!navigator.geolocation || !isSecureContext) {
    put("locStatus", "現在地は利用できません。");
    return;
  }
  const token = ++geoToken;
  const isCurrent = () => token === geoToken && !document.hidden;
  put("gps", "現在地の待機を終了");
  put("locStatus", "現在地を確認中…");
  geoWaitTimer = setTimeout(() => {
    if (!isCurrent()) return;
    cancelGeo("応答がないため待機を終了しました。");
  }, GEO_WAIT_TIMEOUT_MS);
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      if (!isCurrent()) return;
      cancelGeo("現在地を反映しました。");
      $("city").value = "manual";
      $("manual").hidden = false;
      $("manual-open").setAttribute("aria-expanded", "true");
      $("lat").value = pos.coords.latitude.toFixed(4);
      $("lon").value = pos.coords.longitude.toFixed(4);
      draw();
    },
    () => {
      if (!isCurrent()) return;
      cancelGeo("現在地を取得できません。");
    },
    { timeout: 8000, maximumAge: 60000, enableHighAccuracy: false },
  );
};
function stop(message) {
  compassToken++;
  clearTimeout(compassTimer);
  clearTimeout(compassPermissionTimer);
  compassPermissionTimer = undefined;
  active = false;
  pending = false;
  removeEventListener("deviceorientation", orient);
  removeEventListener("deviceorientationabsolute", orient);
  $("compass").disabled = false;
  $("compass").setAttribute("aria-pressed", "false");
  put("compass", "方位磁針を使う");
  put("bearing", message);
}
const COMPASS_PERMISSION_TIMEOUT_MS = 12000;
let compassPermissionTimer;
function waitReading() {
  clearTimeout(compassTimer);
  compassTimer = setTimeout(() => {
    if (active)
      put(
        "bearing",
        "安定した絶対方位を取得できません。縦画面で端末を水平にしてください。",
      );
  }, 4000);
}
function orient(event) {
  if (!active) return;
  const angle =
    globalThis.screen?.orientation?.angle ?? globalThis.orientation ?? 0;
  const r = compassReading(event, angle);
  if (!r) {
    put("bearing", "方位を表示できません。縦画面で端末を水平にしてください。");
    return;
  }
  put(
    "bearing",
    r.label + "：端末の上端 " + (Math.round(r.degrees) % 360) + "°",
  );
  waitReading();
}
$("compass").onclick = async () => {
  if (active) {
    stop("方位磁針を停止しました。");
    return;
  }
  if (pending) return;
  const ctor = globalThis.DeviceOrientationEvent;
  if (!isSecureContext || !ctor) {
    stop(
      "この環境では端末の方位を利用できません。方位角の計算には影響しません。",
    );
    return;
  }
  const token = ++compassToken;
  pending = true;
  $("compass").disabled = true;
  try {
    if (typeof ctor.requestPermission === "function") {
      put("bearing", "許可の応答を待っています。");
      compassPermissionTimer = setTimeout(() => {
        if (token === compassToken && pending)
          stop("方位の許可を確認できませんでした。月の方位角はそのまま使えます。");
      }, COMPASS_PERMISSION_TIMEOUT_MS);
      const permission = await ctor.requestPermission(true);
      if (token !== compassToken) return;
      if (permission !== "granted") throw Error("denied");
      clearTimeout(compassPermissionTimer);
      compassPermissionTimer = undefined;
    }
    active = true;
    pending = false;
    $("compass").disabled = false;
    put("compass", "方位磁針を停止");
    $("compass").setAttribute("aria-pressed", "true");
    put("bearing", "縦画面で端末を水平にして、方位の取得を待ってください。");
    addEventListener("deviceorientation", orient);
    addEventListener("deviceorientationabsolute", orient);
    waitReading();
  } catch {
    if (token === compassToken)
      stop("方位へのアクセスは許可されませんでした。方位角の計算は使えます。");
  }
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    cancelGeo();
    if (active || pending) stop("方位磁針を停止しました。");
  }
});
draw();
