/* 天色、星夜与本地天象：只读系统时区，不调定位，不发外部请求 */
const root = document.documentElement;

/* 时区到代表坐标。只用于估算当地太阳高度，不是访客真实位置 */
const TZ_COORDS = {
  "Asia/Shanghai": [31.23, 121.47],
  "Asia/Chongqing": [29.56, 106.55],
  "Asia/Harbin": [45.8, 126.53],
  "Asia/Urumqi": [43.83, 87.62],
  "Asia/Hong_Kong": [22.32, 114.17],
  "Asia/Macau": [22.2, 113.55],
  "Asia/Taipei": [25.03, 121.56],
  "Asia/Tokyo": [35.68, 139.69],
  "Asia/Seoul": [37.57, 126.98],
  "Asia/Singapore": [1.35, 103.82],
  "Asia/Bangkok": [13.76, 100.5],
  "Asia/Kolkata": [28.61, 77.21],
  "Asia/Dubai": [25.2, 55.27],
  "Europe/London": [51.51, -0.13],
  "Europe/Paris": [48.86, 2.35],
  "Europe/Berlin": [52.52, 13.4],
  "Europe/Madrid": [40.42, -3.7],
  "Europe/Rome": [41.9, 12.5],
  "Europe/Moscow": [55.76, 37.62],
  "America/New_York": [40.71, -74.01],
  "America/Chicago": [41.88, -87.63],
  "America/Denver": [39.74, -104.99],
  "America/Los_Angeles": [34.05, -118.24],
  "America/Toronto": [43.65, -79.38],
  "America/Sao_Paulo": [-23.55, -46.63],
  "America/Mexico_City": [19.43, -99.13],
  "Australia/Sydney": [-33.87, 151.21],
  "Australia/Perth": [-31.95, 115.86],
  "Pacific/Auckland": [-36.85, 174.76],
  "Africa/Cairo": [30.04, 31.24],
  "Africa/Johannesburg": [-26.2, 28.05],
  "UTC": [51.48, 0],
  "Etc/UTC": [51.48, 0]
};

/* 时区名缺失时按 UTC 偏移兜底，只取一个中纬代表值 */
const OFFSET_LAT = {
  "-12": -13.8, "-11": -14, "-10": 21, "-9": 38, "-8": 34, "-7": 34,
  "-6": 41, "-5": 40, "-4": -16, "-3": -23, "-2": -8, "-1": 38,
  "0": 51, "1": 48, "2": 30, "3": 30, "4": 25, "5": 25, "6": 23,
  "7": 21, "8": 31, "9": 37, "10": -33, "11": -33, "12": -36, "13": -36, "14": -14
};

/* 6 套低饱和霞光色板，每日按日期字符串选一套 */
const PALETTES = [
  {
    name: "杏粉雾蓝",
    dawn: ["#ede3de", "#f1e8e1", "#f4efe9", "rgba(235,190,170,0.46)", "rgba(176,198,219,0.34)"],
    dusk: ["#ecdcd4", "#eddfd6", "#f1e8df", "rgba(230,165,136,0.44)", "rgba(168,185,206,0.28)"]
  },
  {
    name: "柔琥珀冷灰青",
    dawn: ["#efe7d8", "#f2ebdf", "#f3efe7", "rgba(232,197,146,0.4)", "rgba(166,187,194,0.34)"],
    dusk: ["#ecdcc4", "#eadfd0", "#efe8dc", "rgba(222,168,112,0.45)", "rgba(152,172,178,0.28)"]
  },
  {
    name: "浅丁香晴白",
    dawn: ["#e9e4ee", "#f0ecf1", "#f4f2ee", "rgba(203,182,214,0.38)", "rgba(196,208,222,0.3)"],
    dusk: ["#e8dfea", "#eee5ea", "#f2ece7", "rgba(206,166,186,0.4)", "rgba(180,193,210,0.28)"]
  },
  {
    name: "雾粉米白",
    dawn: ["#eee4e2", "#f2eae5", "#f5f0e8", "rgba(229,182,173,0.42)", "rgba(190,201,214,0.3)"],
    dusk: ["#ecd9d5", "#eedfd8", "#f1e9e1", "rgba(226,158,138,0.44)", "rgba(170,183,202,0.25)"]
  },
  {
    name: "淡金浅灰蓝",
    dawn: ["#ece6d8", "#f1ebe0", "#f2f0ea", "rgba(233,202,154,0.42)", "rgba(170,190,210,0.34)"],
    dusk: ["#e9d8c2", "#e9dcc9", "#eee7dc", "rgba(224,172,114,0.46)", "rgba(158,177,190,0.26)"]
  },
  {
    name: "藕荷淡青",
    dawn: ["#e9e1e7", "#eee9ea", "#f1f2ed", "rgba(207,180,202,0.4)", "rgba(168,196,188,0.32)"],
    dusk: ["#e6d9de", "#ece2e2", "#eef0e9", "rgba(210,164,176,0.4)", "rgba(154,184,178,0.27)"]
  }
];

const DAY_GRADIENT =
  "radial-gradient(92% 56% at 12% 0%, rgba(214,222,235,0.34) 0%, transparent 66%), " +
  "radial-gradient(80% 52% at 90% 100%, rgba(246,226,204,0.32) 0%, transparent 68%), " +
  "linear-gradient(180deg, #f4f2ed 0%, #f3f0ea 56%, #f1eee7 100%)";

const LIGHT_NIGHT_GRADIENT =
  "radial-gradient(92% 54% at 16% 0%, rgba(110,118,136,0.3) 0%, transparent 66%), " +
  "radial-gradient(80% 50% at 88% 100%, rgba(86,80,88,0.24) 0%, transparent 72%), " +
  "linear-gradient(180deg, #45474e 0%, #3b3d44 50%, #32343a 100%)";

const DARK_DAY_GRADIENT =
  "radial-gradient(96% 58% at 50% 108%, rgba(126,108,86,0.18) 0%, transparent 66%), " +
  "radial-gradient(74% 50% at 8% 0%, rgba(84,96,118,0.13) 0%, transparent 72%), " +
  "linear-gradient(180deg, #1a1918 0%, #171615 54%, #141312 100%)";

const DARK_DEEP_GRADIENT =
  "radial-gradient(96% 56% at 50% 110%, rgba(104,88,70,0.1) 0%, transparent 64%), " +
  "radial-gradient(72% 48% at 10% 0%, rgba(70,80,100,0.08) 0%, transparent 72%), " +
  "linear-gradient(180deg, #141312 0%, #111010 52%, #0d0c0b 100%)";

/* 2026–2060 年 NASA 日月食目录，格式 UTC ISO + 类型 */
const SOLAR_ROWS = [
  "2026-02-17T12:13:05Z:A", "2026-08-12T17:47:05Z:T",
  "2027-02-06T16:00:47Z:A", "2027-08-02T10:07:49Z:T",
  "2028-01-26T15:08:58Z:A", "2028-07-22T02:56:39Z:T",
  "2029-01-14T17:13:47Z:P", "2029-06-12T04:06:13Z:P",
  "2029-07-11T15:37:18Z:P", "2029-12-05T15:03:57Z:P",
  "2030-06-01T06:29:13Z:A", "2030-11-25T06:51:37Z:T",
  "2031-05-21T07:16:04Z:A", "2031-11-14T21:07:30Z:H",
  "2032-05-09T13:26:42Z:A", "2032-11-03T05:34:12Z:P",
  "2033-03-30T18:02:35Z:T", "2033-09-23T13:54:31Z:P",
  "2034-03-20T10:18:45Z:T", "2034-09-12T16:19:27Z:A",
  "2035-03-09T23:05:53Z:A", "2035-09-02T01:56:46Z:T",
  "2036-02-27T04:46:49Z:P", "2036-07-23T10:32:06Z:P",
  "2036-08-21T17:25:45Z:P", "2037-01-16T09:48:55Z:P",
  "2037-07-13T02:40:35Z:T", "2038-01-05T13:47:10Z:A",
  "2038-07-02T13:32:54Z:A", "2038-12-26T01:00:10Z:T",
  "2039-06-21T17:12:53Z:A", "2039-12-15T16:23:46Z:T",
  "2040-05-11T03:43:02Z:P", "2040-11-04T19:09:01Z:P",
  "2041-04-30T11:52:20Z:T", "2041-10-25T01:36:21Z:A",
  "2042-04-20T02:17:30Z:T", "2042-10-14T02:00:41Z:A",
  "2043-04-09T18:57:49Z:T", "2043-10-03T03:01:48Z:A",
  "2044-02-28T20:24:39Z:A", "2044-08-23T01:17:01Z:T",
  "2045-02-16T23:56:06Z:A", "2045-08-12T17:42:39Z:T",
  "2046-02-05T23:06:26Z:A", "2046-08-02T10:21:13Z:T",
  "2047-01-26T01:33:17Z:P", "2047-06-23T10:52:30Z:P",
  "2047-07-22T22:36:16Z:P", "2047-12-16T23:50:12Z:P",
  "2048-06-11T12:58:52Z:A", "2048-12-05T15:35:27Z:T",
  "2049-05-31T13:59:58Z:A", "2049-11-25T05:33:47Z:H",
  "2050-05-20T20:42:50Z:H", "2050-11-14T13:30:52Z:P",
  "2051-04-11T02:10:38Z:P", "2051-10-04T21:02:14Z:P",
  "2052-03-30T18:31:52Z:T", "2052-09-22T23:39:09Z:A",
  "2053-03-20T07:08:19Z:A", "2053-09-12T09:34:09Z:T",
  "2054-03-09T12:33:40Z:P", "2054-08-03T18:04:01Z:P",
  "2054-09-02T01:09:33Z:P", "2055-01-27T17:54:05Z:P",
  "2055-07-24T09:57:49Z:T", "2056-01-16T22:16:45Z:A",
  "2056-07-12T20:21:58Z:A", "2057-01-05T09:47:51Z:T",
  "2057-07-01T23:40:15Z:A", "2057-12-26T01:14:35Z:T",
  "2058-05-22T10:39:25Z:P", "2058-06-21T00:19:34Z:P",
  "2058-11-16T03:23:07Z:P", "2059-05-11T19:22:15Z:T",
  "2059-11-05T09:18:14Z:A", "2060-04-30T10:09:59Z:T",
  "2060-10-24T09:24:10Z:A",
];

const LUNAR_ROWS = [
  "2026-03-03T11:34:52Z:T", "2026-08-28T04:14:04Z:P",
  "2027-02-20T23:14:06Z:N", "2027-07-18T16:04:09Z:N",
  "2027-08-17T07:14:59Z:N", "2028-01-12T04:14:13Z:P",
  "2028-07-06T18:20:57Z:P", "2028-12-31T16:53:15Z:T",
  "2029-06-26T03:23:22Z:T", "2029-12-20T22:43:12Z:T",
  "2030-06-15T18:34:34Z:P", "2030-12-09T22:28:51Z:N",
  "2031-05-07T03:52:02Z:N", "2031-06-05T11:45:17Z:N",
  "2031-10-30T07:46:45Z:N", "2032-04-25T15:14:51Z:T",
  "2032-10-18T19:03:40Z:T", "2033-04-14T19:13:51Z:T",
  "2033-10-08T10:56:23Z:T", "2034-04-03T19:06:59Z:N",
  "2034-09-28T02:47:37Z:P", "2035-02-22T09:06:12Z:N",
  "2035-08-19T01:12:15Z:P", "2036-02-11T22:13:06Z:T",
  "2036-08-07T02:52:32Z:T", "2037-01-31T14:01:38Z:T",
  "2037-07-27T04:09:53Z:P", "2038-01-21T03:49:52Z:N",
  "2038-06-17T02:45:02Z:N", "2038-07-16T11:35:56Z:N",
  "2038-12-11T17:45:00Z:N", "2039-06-06T18:54:25Z:P",
  "2039-11-30T16:56:28Z:P", "2040-05-26T11:46:22Z:T",
  "2040-11-18T19:04:41Z:T", "2041-05-16T00:43:03Z:P",
  "2041-11-08T04:35:05Z:P", "2042-04-05T14:30:11Z:N",
  "2042-09-29T10:45:47Z:N", "2043-03-25T14:32:04Z:T",
  "2043-09-19T01:51:50Z:T", "2044-03-13T19:38:33Z:T",
  "2044-09-07T11:20:44Z:T", "2045-03-03T07:43:26Z:N",
  "2045-08-27T13:54:50Z:N", "2046-01-22T13:02:37Z:P",
  "2046-07-18T01:06:05Z:P", "2047-01-12T01:26:14Z:T",
  "2047-07-07T10:35:45Z:T", "2048-01-01T06:53:55Z:T",
  "2048-06-26T02:02:28Z:P", "2048-12-20T06:27:48Z:N",
  "2049-05-17T11:26:39Z:N", "2049-06-15T19:14:12Z:N",
  "2049-11-09T15:52:11Z:N", "2050-05-06T22:32:02Z:T",
  "2050-10-30T03:21:47Z:T", "2051-04-26T02:16:28Z:T",
  "2051-10-19T19:11:50Z:T", "2052-04-14T02:18:06Z:N",
  "2052-10-08T10:45:58Z:P", "2053-03-04T17:22:10Z:N",
  "2053-08-29T08:05:50Z:N", "2054-02-22T06:51:27Z:T",
  "2054-08-18T09:26:30Z:T", "2055-02-11T22:46:17Z:T",
  "2055-08-07T10:53:18Z:P", "2056-02-01T12:26:06Z:N",
  "2056-06-27T10:03:09Z:N", "2056-07-26T18:43:24Z:N",
  "2056-12-22T01:48:56Z:N", "2057-06-17T02:26:20Z:P",
  "2057-12-11T00:53:38Z:P", "2058-06-06T19:15:48Z:T",
  "2058-11-30T03:16:18Z:T", "2059-05-27T07:55:35Z:P",
  "2059-11-19T13:01:36Z:P", "2060-04-15T21:37:04Z:N",
  "2060-10-09T18:53:32Z:N", "2060-11-08T04:04:15Z:N",
];

const SOLAR_TYPE_LABEL = { T: "日全食", A: "日环食", P: "日偏食", H: "混合食" };
const LUNAR_TYPE_LABEL = { T: "月全食", P: "月偏食", N: "半影月食" };
const SOLAR_PRIORITY = { P: 1, H: 2, A: 3, T: 4 };
const LUNAR_PRIORITY = { N: 1, P: 2, T: 3 };

const SHOWERS = {
  quadrantids: { label: "象限仪座流星雨" },
  perseids: { label: "英仙座流星雨" },
  geminids: { label: "双子座流星雨" }
};

const SKY_PREVIEWS = new Set([
  "dawn", "noon", "dusk", "night", "geminids", "solar-eclipse", "lunar-eclipse"
]);

const SLOT_IDS = [
  "left-top", "left-mid", "left-bottom",
  "right-top", "right-mid", "right-bottom",
  "top-left", "top-right"
];

const RAD = Math.PI / 180;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

function localDateKey(date) {
  return `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}`;
}

function isoLocalDateKey(date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function fnv1a(str) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function prevDateKey(key) {
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(4, 6)) - 1;
  const day = Number(key.slice(6, 8));
  const date = new Date(Date.UTC(year, month, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}`;
}

const paletteIndexCache = new Map();

/* 日期字符串哈希选色板，同时确保相邻两天不会撞到同一套 */
function paletteIndexForDate(rawKey) {
  const key = String(rawKey);
  if (paletteIndexCache.has(key)) return paletteIndexCache.get(key);
  const chain = [];
  let cursor = key;
  while (!paletteIndexCache.has(cursor) && cursor > "20251231" && chain.length < 20000) {
    chain.push(cursor);
    cursor = prevDateKey(cursor);
  }
  let prev = paletteIndexCache.has(cursor) ? paletteIndexCache.get(cursor) : null;
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    const current = chain[i];
    let index = fnv1a(current) % PALETTES.length;
    if (prev !== null && index === prev) index = (index + 1) % PALETTES.length;
    paletteIndexCache.set(current, index);
    prev = index;
  }
  return paletteIndexCache.get(key);
}

function paletteCss(palette, kind) {
  const [top, mid, bottom, glowA, glowB] = palette[kind];
  return (
    `radial-gradient(92% 58% at 10% 0%, ${glowA} 0%, transparent 64%), ` +
    `radial-gradient(84% 54% at 92% 100%, ${glowB} 0%, transparent 68%), ` +
    `linear-gradient(180deg, ${top} 0%, ${mid} 52%, ${bottom} 100%)`
  );
}

function getPaletteForDate(rawKey) {
  const key = String(rawKey);
  const index = paletteIndexForDate(key);
  const palette = PALETTES[index];
  return {
    dateKey: key,
    index,
    name: palette.name,
    dawn: palette.dawn.slice(),
    dusk: palette.dusk.slice(),
    dawnCss: paletteCss(palette, "dawn"),
    duskCss: paletteCss(palette, "dusk")
  };
}

function parseEclipseRows(rows, labels, kind) {
  return rows.map((row) => {
    const splitAt = row.lastIndexOf(":");
    const utcIso = row.slice(0, splitAt);
    const type = row.slice(splitAt + 1);
    const local = new Date(utcIso);
    return {
      utc: utcIso,
      utcDate: utcIso.slice(0, 10),
      utcTime: utcIso.slice(11, 19),
      type,
      label: labels[type],
      kind,
      localDateKey: localDateKey(local),
      localDate: isoLocalDateKey(local)
    };
  });
}

const SOLAR_TABLE = parseEclipseRows(SOLAR_ROWS, SOLAR_TYPE_LABEL, "solar");
const LUNAR_TABLE = parseEclipseRows(LUNAR_ROWS, LUNAR_TYPE_LABEL, "lunar");

function buildLocalEclipseMap(table, priority) {
  const map = new Map();
  table.forEach((event) => {
    const prev = map.get(event.localDateKey);
    if (!prev || priority[event.type] > priority[prev.type]) {
      map.set(event.localDateKey, event);
    }
  });
  return map;
}

const SOLAR_LOCAL_MAP = buildLocalEclipseMap(SOLAR_TABLE, SOLAR_PRIORITY);
const LUNAR_LOCAL_MAP = buildLocalEclipseMap(LUNAR_TABLE, LUNAR_PRIORITY);

function getShowerForDate(key) {
  const month = Number(key.slice(4, 6));
  const day = Number(key.slice(6, 8));
  if (month === 1 && (day === 3 || day === 4)) return "quadrantids";
  if (month === 8 && (day === 12 || day === 13)) return "perseids";
  if (month === 12 && (day === 13 || day === 14)) return "geminids";
  return "";
}

function readSkyParam() {
  const value = new URLSearchParams(window.location.search).get("sky");
  return value && SKY_PREVIEWS.has(value) ? value : "";
}

function resolveTimezone(now) {
  let timezone = "";
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    timezone = "";
  }
  const offsetHours = -now.getTimezoneOffset() / 60;
  if (timezone && TZ_COORDS[timezone]) {
    return {
      timezone,
      geoSource: "timezone",
      lat: TZ_COORDS[timezone][0],
      lon: TZ_COORDS[timezone][1],
      offsetHours
    };
  }
  const rounded = clamp(Math.round(offsetHours), -12, 14);
  const lat = OFFSET_LAT[String(rounded)];
  return {
    timezone: timezone || `UTC${offsetHours >= 0 ? "+" : ""}${offsetHours}`,
    geoSource: "offset",
    lat: lat === undefined ? 30 : lat,
    lon: clamp(offsetHours * 15, -180, 180),
    offsetHours
  };
}

function computeSolar(date, lat, lon, offsetHours) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();
  const dayOfYear = Math.floor((Date.UTC(year, month, day) - Date.UTC(year, 0, 1)) / 86400000) + 1;
  const hours = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const minutesLocal = hours * 60;
  const gamma = (2 * Math.PI / 365) * (dayOfYear - 1 + (hours - 12) / 24);
  const eqtime = 229.18 * (
    0.000075 +
    0.001868 * Math.cos(gamma) -
    0.032077 * Math.sin(gamma) -
    0.014615 * Math.cos(2 * gamma) -
    0.040849 * Math.sin(2 * gamma)
  );
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const tst = minutesLocal + eqtime + 4 * lon - 60 * offsetHours;
  const ha = (tst / 4 - 180) * RAD;
  const latRad = lat * RAD;
  const cosZenith =
    Math.sin(latRad) * Math.sin(decl) +
    Math.cos(latRad) * Math.cos(decl) * Math.cos(ha);
  const elevation = 90 - Math.acos(clamp(cosZenith, -1, 1)) / RAD;
  const solarNoonMin = 720 - 4 * lon - eqtime + 60 * offsetHours;

  function hourAngleForAltitude(altDeg) {
    const cosH =
      (Math.sin(altDeg * RAD) - Math.sin(latRad) * Math.sin(decl)) /
      (Math.cos(latRad) * Math.cos(decl));
    if (cosH >= 1 || cosH <= -1) return null;
    return Math.acos(cosH) / RAD;
  }

  function boundsForAltitude(altDeg) {
    const h = hourAngleForAltitude(altDeg);
    if (h === null) return { rise: null, set: null };
    return { rise: solarNoonMin - 4 * h, set: solarNoonMin + 4 * h };
  }

  const horizon = boundsForAltitude(-0.833);
  const civil = boundsForAltitude(-6);
  const astronomical = boundsForAltitude(-12);

  return {
    elevation,
    solarNoonMin,
    sunriseMin: horizon.rise,
    sunsetMin: horizon.set,
    civilDawnMin: civil.rise,
    civilDuskMin: civil.set,
    deepStartMin: astronomical.set,
    deepEndMin: astronomical.rise,
    nowMin: minutesLocal
  };
}

function classifyPhase(elevation, nowMin, solar) {
  if (elevation < -6) {
    return { phase: "night", subphase: elevation < -12 ? "deep-night" : "evening" };
  }
  if (elevation <= 4) {
    const rising = solar.solarNoonMin === null ? true : nowMin < solar.solarNoonMin;
    return rising
      ? { phase: "dawn", subphase: "dawn" }
      : { phase: "dusk", subphase: "dusk" };
  }
  const diff = nowMin - solar.solarNoonMin;
  const subphase = Math.abs(diff) <= 90 ? "noon" : (diff < 0 ? "morning" : "afternoon");
  return { phase: "day", subphase };
}

function buildStarSvg({ count, seed, minR, maxR, minOpacity, maxOpacity, warmRatio }) {
  const rand = mulberry32(seed);
  const circles = [];
  for (let i = 0; i < count; i += 1) {
    const x = (rand() * 1000).toFixed(1);
    const y = (rand() * 700).toFixed(1);
    const r = (minR + Math.pow(rand(), 2.2) * (maxR - minR)).toFixed(2);
    const opacity = (minOpacity + Math.pow(rand(), 1.6) * (maxOpacity - minOpacity)).toFixed(2);
    const colorRoll = rand();
    const color = colorRoll < warmRatio ? "#f2eadb" : colorRoll < warmRatio + 0.34 ? "#dfe6f3" : "#ffffff";
    circles.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" fill-opacity="${opacity}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 700" preserveAspectRatio="xMidYMid slice">${circles.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function getMetrics() {
  const width = window.innerWidth || root.clientWidth || 1440;
  const height = window.innerHeight || root.clientHeight || 900;
  const main = document.querySelector("main");
  let left = Math.max(0, (width - 1152) / 2);
  let right = Math.min(width, left + 1152);
  if (main) {
    const rect = main.getBoundingClientRect();
    if (rect.width > 0) {
      left = rect.left;
      right = rect.right;
    }
  }
  const topbarWrap = document.querySelector(".topbar-wrap");
  const topbarBottom = topbarWrap ? topbarWrap.getBoundingClientRect().bottom : 0;
  return { width, height, left, right, topbarBottom };
}

function pickSlotIndex(metrics, random) {
  const sideCapable = metrics.left >= 96 && metrics.width - metrics.right >= 96;
  const valid = [];
  for (let i = 0; i < SLOT_IDS.length; i += 1) {
    if (i < 6 && !sideCapable) continue;
    valid.push(i);
  }
  let candidates = valid.filter((id) => !recentSlots.includes(id));
  if (!candidates.length && valid.length > 1) {
    const last = recentSlots[recentSlots.length - 1];
    candidates = valid.filter((id) => id !== last);
  }
  if (!candidates.length) candidates = valid;
  return candidates[Math.floor(random() * candidates.length)];
}

function pointForSlot(slotIndex, metrics, random) {
  const w = metrics.width;
  const h = metrics.height;
  const leftHi = Math.max(18, metrics.left - 18);
  const leftLo = Math.max(6, leftHi - 86);
  const rightLo = Math.min(w - 18, metrics.right + 18);
  const rightHi = Math.min(w - 6, rightLo + 86);
  const topY = () => 3 + random() * 5;
  switch (slotIndex) {
    case 0:
      return { x: leftLo + random() * Math.max(0, leftHi - leftLo), y: h * (0.16 + random() * 0.14) };
    case 1:
      return { x: leftLo + random() * Math.max(0, leftHi - leftLo), y: h * (0.38 + random() * 0.18) };
    case 2:
      return { x: leftLo + random() * Math.max(0, leftHi - leftLo), y: h * (0.64 + random() * 0.16) };
    case 3:
      return { x: rightLo + random() * Math.max(0, rightHi - rightLo), y: h * (0.18 + random() * 0.14) };
    case 4:
      return { x: rightLo + random() * Math.max(0, rightHi - rightLo), y: h * (0.4 + random() * 0.18) };
    case 5:
      return { x: rightLo + random() * Math.max(0, rightHi - rightLo), y: h * (0.66 + random() * 0.16) };
    case 6:
      return { x: w * (0.26 + random() * 0.18), y: topY() };
    default:
      return { x: w * (0.56 + random() * 0.18), y: topY() };
  }
}

function angleForSlot(slotIndex, showerMode, subtle) {
  if (showerMode) return 152;
  if (subtle) {
    if (slotIndex < 3) return 150;
    if (slotIndex < 6) return 30;
    return slotIndex === 6 ? 6 : 174;
  }
  let base;
  if (slotIndex < 3) base = 152;
  else if (slotIndex < 6) base = 28;
  else base = slotIndex === 6 ? 6 : 174;
  return base + (Math.random() * 2 - 1) * 4;
}

let skyLayer = null;
let washLayers = [];
let activeWash = 0;
let currentWashKey = "";
let footerNote = null;
let meteorEls = [];
let meteorPoolIndex = 0;
let meteorTimer = null;
let meteorExtraTimer = null;
let meteorSchedulerKey = "";
let refreshTimer = null;
let forcedSky = "";
let runtime = null;
let recentSlots = [];
let recentMeteors = [];
let lastPointerCheck = 0;
let mouseMeteorReadyAt = 0;
let mouseMeteorCount = 0;
const reducedMedia = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

function isReducedMotion() {
  if (reducedMedia) return reducedMedia.matches;
  return root.classList.contains("reduce-motion");
}

function themeNow() {
  return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

function applyWash(gradient, key, instant) {
  if (!washLayers.length || key === currentWashKey) return;
  currentWashKey = key;
  const prevIndex = activeWash;
  const nextIndex = washLayers.length > 1 ? 1 - activeWash : 0;
  const next = washLayers[nextIndex];
  const prev = washLayers[prevIndex];
  if (!next) return;
  next.style.background = gradient;
  if (instant || nextIndex === prevIndex) {
    next.style.transition = "none";
    if (prev && prev !== next) prev.style.transition = "none";
    next.classList.add("is-active");
    if (prev && prev !== next) prev.classList.remove("is-active");
    void next.offsetWidth;
    requestAnimationFrame(() => {
      next.style.transition = "";
      if (prev && prev !== next) prev.style.transition = "";
    });
  } else {
    next.classList.add("is-active");
    prev.classList.remove("is-active");
  }
  activeWash = nextIndex;
}

function updateFooterNote(label) {
  if (!footerNote) return;
  if (label) {
    footerNote.textContent = label;
    footerNote.hidden = false;
  } else {
    footerNote.textContent = "";
    footerNote.hidden = true;
  }
}

function applyPaletteVars(dateKey) {
  const palette = getPaletteForDate(dateKey);
  root.style.setProperty("--sky-palette-index", String(palette.index));
  root.style.setProperty("--sky-palette-name", palette.name);
  root.style.setProperty("--sky-palette-dawn", palette.dawnCss);
  root.style.setProperty("--sky-palette-dusk", palette.duskCss);
  return palette;
}

function resolveEvent(dateKey, forced) {
  const solarEvent = SOLAR_LOCAL_MAP.get(dateKey) || null;
  const lunarEvent = LUNAR_LOCAL_MAP.get(dateKey) || null;
  const showerDate = getShowerForDate(dateKey);
  let eclipse = "";
  let shower = "";
  let label = "";
  if (forced === "solar-eclipse") {
    eclipse = "solar";
    label = "今日 · 日全食";
  } else if (forced === "lunar-eclipse") {
    eclipse = "lunar";
    label = "今夜 · 月全食";
  } else if (forced === "geminids") {
    shower = "geminids";
    label = "今夜 · 双子座流星雨";
  } else if (!forced) {
    if (solarEvent) {
      eclipse = "solar";
      label = `今日 · ${solarEvent.label}`;
    } else if (lunarEvent) {
      eclipse = "lunar";
      label = `今夜 · ${lunarEvent.label}`;
    } else if (showerDate) {
      shower = showerDate;
      label = `今夜 · ${SHOWERS[showerDate].label}`;
    }
  }
  return { eclipse, shower, label, solarEvent, lunarEvent, showerDate };
}

function computeState(now, instant = false) {
  const theme = themeNow();
  const tz = resolveTimezone(now);
  const solar = computeSolar(now, tz.lat, tz.lon, tz.offsetHours);
  const dateKey = localDateKey(now);
  const forced = forcedSky;
  let phase;
  let subphase;
  let isNight;
  let isDeep;

  if (forced === "dawn") {
    phase = "dawn";
    subphase = "dawn";
    isNight = false;
    isDeep = false;
  } else if (forced === "noon") {
    phase = "day";
    subphase = "noon";
    isNight = false;
    isDeep = false;
  } else if (forced === "dusk") {
    phase = "dusk";
    subphase = "dusk";
    isNight = false;
    isDeep = false;
  } else if (forced === "night" || forced === "geminids" || forced === "lunar-eclipse") {
    phase = "night";
    subphase = "deep-night";
    isNight = true;
    isDeep = true;
  } else if (forced === "solar-eclipse") {
    phase = "day";
    subphase = "noon";
    isNight = false;
    isDeep = false;
  } else {
    const classified = classifyPhase(solar.elevation, solar.nowMin, solar);
    phase = classified.phase;
    subphase = classified.subphase;
    isNight = phase === "night";
    isDeep = isNight && solar.elevation < -12;
  }

  const event = resolveEvent(dateKey, forced);
  const palette = applyPaletteVars(dateKey);
  let gradient;
  let washKey;

  if (theme === "dark") {
    if (isDeep) {
      gradient = DARK_DEEP_GRADIENT;
      washKey = "dark-deep";
    } else {
      gradient = DARK_DAY_GRADIENT;
      washKey = isNight ? "dark-evening" : "dark-day";
    }
  } else if (isNight) {
    gradient = LIGHT_NIGHT_GRADIENT;
    washKey = "light-night";
  } else if (phase === "dawn") {
    gradient = palette.dawnCss;
    washKey = `light-dawn-${dateKey}-${palette.index}`;
  } else if (phase === "dusk") {
    gradient = palette.duskCss;
    washKey = `light-dusk-${dateKey}-${palette.index}`;
  } else {
    gradient = DAY_GRADIENT;
    washKey = `light-day-${dateKey}-${palette.index}`;
  }

  const snapshot = {
    timezone: tz.timezone,
    geoSource: tz.geoSource,
    lat: Number(tz.lat.toFixed(2)),
    lon: Number(tz.lon.toFixed(2)),
    utcOffsetHours: tz.offsetHours,
    dateKey,
    nowIso: now.toISOString(),
    solarElevation: Number(solar.elevation.toFixed(2)),
    solarNoonMin: solar.solarNoonMin === null ? null : Number(solar.solarNoonMin.toFixed(1)),
    sunriseMin: solar.sunriseMin === null ? null : Number(solar.sunriseMin.toFixed(1)),
    sunsetMin: solar.sunsetMin === null ? null : Number(solar.sunsetMin.toFixed(1)),
    civilDawnMin: solar.civilDawnMin === null ? null : Number(solar.civilDawnMin.toFixed(1)),
    civilDuskMin: solar.civilDuskMin === null ? null : Number(solar.civilDuskMin.toFixed(1)),
    phase,
    subphase,
    isNight,
    deepNight: isDeep,
    theme,
    forced,
    eclipse: event.eclipse,
    shower: event.shower,
    footerNote: event.label,
    paletteIndex: palette.index,
    paletteName: palette.name,
    washKey,
    gradient
  };

  root.setAttribute("data-sky-phase", phase);
  root.setAttribute("data-sky-subphase", subphase);
  root.setAttribute("data-sky-night", isNight ? "1" : "0");
  root.setAttribute("data-sky-deep", isDeep ? "1" : "0");
  if (event.eclipse) root.setAttribute("data-sky-eclipse", event.eclipse);
  else root.removeAttribute("data-sky-eclipse");
  if (event.shower) root.setAttribute("data-sky-shower", event.shower);
  else root.removeAttribute("data-sky-shower");
  if (forced) root.setAttribute("data-sky-forced", forced);
  else root.removeAttribute("data-sky-forced");

  applyWash(gradient, washKey, instant);
  updateFooterNote(event.label);
  return snapshot;
}

function getMeteorContext() {
  if (!runtime) return { allowed: false, mode: "normal" };
  let allowed;
  const forced = runtime.forced;
  if (forced === "night" || forced === "geminids" || forced === "lunar-eclipse") {
    allowed = true;
  } else if (forced === "dawn" || forced === "noon" || forced === "dusk" || forced === "solar-eclipse") {
    allowed = false;
  } else {
    allowed = runtime.theme === "dark" || runtime.phase === "night";
  }
  allowed = allowed && !isReducedMotion() && !document.hidden;
  return { allowed, mode: runtime.shower ? "shower" : "normal" };
}

function clearMeteorTimers() {
  if (meteorTimer !== null) {
    clearTimeout(meteorTimer);
    meteorTimer = null;
  }
  if (meteorExtraTimer !== null) {
    clearTimeout(meteorExtraTimer);
    meteorExtraTimer = null;
  }
}

function armNextMeteor(mode) {
  if (document.hidden || isReducedMotion()) return;
  const range = mode === "shower" ? [5000, 9000] : [18000, 28000];
  const delay = range[0] + Math.random() * (range[1] - range[0]);
  meteorTimer = setTimeout(() => {
    meteorTimer = null;
    const ctx = getMeteorContext();
    if (!ctx.allowed) {
      meteorSchedulerKey = "";
      return;
    }
    fireMeteor();
    if (ctx.mode === "shower" && Math.random() < 0.45) {
      meteorExtraTimer = setTimeout(() => {
        meteorExtraTimer = null;
        const nextCtx = getMeteorContext();
        if (nextCtx.allowed) fireMeteor();
      }, 600 + Math.random() * 700);
    }
    armNextMeteor(ctx.mode);
  }, delay);
}

function ensureMeteorScheduler(forceRestart) {
  const ctx = getMeteorContext();
  if (!ctx.allowed) {
    clearMeteorTimers();
    meteorSchedulerKey = "";
    return;
  }
  const key = `${ctx.mode}|${runtime.theme}|${runtime.phase}|${runtime.shower}|${runtime.dateKey}|${runtime.forced}`;
  if (!forceRestart && key === meteorSchedulerKey && (meteorTimer !== null || meteorExtraTimer !== null)) {
    return;
  }
  clearMeteorTimers();
  meteorSchedulerKey = key;
  armNextMeteor(ctx.mode);
}

function fireMeteor(options = {}) {
  const ctx = getMeteorContext();
  if (!ctx.allowed || !runtime) return null;
  const metrics = getMetrics();
  const random = Math.random;
  let slotIndex;
  if (typeof options.slotId === "number") {
    slotIndex = clamp(options.slotId, 0, SLOT_IDS.length - 1);
  } else if (typeof options.slotId === "string") {
    const found = SLOT_IDS.indexOf(options.slotId);
    slotIndex = found >= 0 ? found : pickSlotIndex(metrics, random);
  } else {
    slotIndex = pickSlotIndex(metrics, random);
  }
  if (slotIndex < 6 && (metrics.left < 96 || metrics.width - metrics.right < 96) && !options.origin) {
    slotIndex = slotIndex === 6 ? 7 : 6;
  }

  const subtle = Boolean(options.subtle);
  const shower = ctx.mode === "shower" && !subtle;
  let point;
  if (options.origin && Number.isFinite(options.origin.x) && Number.isFinite(options.origin.y)) {
    point = {
      x: clamp(options.origin.x, 4, metrics.width - 4),
      y: clamp(options.origin.y, 2, metrics.height - 4)
    };
  } else {
    point = pointForSlot(slotIndex, metrics, random);
  }

  const angle = shower ? 152 : angleForSlot(slotIndex, false, subtle);
  const len = subtle ? 70 + random() * 22 : shower ? 130 + random() * 44 : 88 + random() * 40;
  const dist = subtle ? 82 + random() * 24 : shower ? 168 + random() * 72 : 108 + random() * 56;
  const duration = subtle ? 0.8 : shower ? 1.05 + random() * 0.35 : 0.82 + random() * 0.42;
  const opacity = subtle
    ? (runtime.theme === "dark" ? 0.5 : 0.38)
    : (runtime.theme === "dark" ? 0.76 : 0.56);
  const dir = angle * RAD;
  const dx = Math.cos(dir) * dist;
  const dy = Math.sin(dir) * dist;

  const el = meteorEls[meteorPoolIndex % Math.max(1, meteorEls.length)];
  meteorPoolIndex += 1;
  if (el) {
    el.classList.remove("is-flying", "is-subtle");
    el.style.setProperty("--m-x", `${point.x.toFixed(1)}px`);
    el.style.setProperty("--m-y", `${point.y.toFixed(1)}px`);
    el.style.setProperty("--m-len", `${len.toFixed(1)}px`);
    el.style.setProperty("--m-angle", `${angle.toFixed(1)}deg`);
    el.style.setProperty("--m-dx", `${dx.toFixed(1)}px`);
    el.style.setProperty("--m-dy", `${dy.toFixed(1)}px`);
    el.style.setProperty("--m-duration", `${duration.toFixed(2)}s`);
    el.style.setProperty("--m-opacity", opacity.toFixed(2));
    void el.offsetWidth;
    if (subtle) el.classList.add("is-subtle");
    el.classList.add("is-flying");
  }

  recentSlots.push(slotIndex);
  if (recentSlots.length > 2) recentSlots.shift();

  const outsideContent =
    point.x < metrics.left - 2 || point.x > metrics.right + 2 || point.y < 14;
  const record = {
    slotId: SLOT_IDS[slotIndex],
    slotIndex,
    x: Number(point.x.toFixed(1)),
    y: Number(point.y.toFixed(1)),
    angle: Number(angle.toFixed(1)),
    length: Number(len.toFixed(1)),
    duration: Number(duration.toFixed(2)),
    subtle,
    shower,
    theme: runtime.theme,
    phase: runtime.phase,
    outsideContent,
    at: Date.now()
  };
  recentMeteors.push(record);
  if (recentMeteors.length > 30) recentMeteors.shift();
  return record;
}

function handlePointerMove(event) {
  if (event.pointerType && event.pointerType !== "mouse") return;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (window.matchMedia("(pointer: coarse)").matches) return;
  const ctx = getMeteorContext();
  if (!ctx.allowed) return;
  const now = performance.now();
  if (now - lastPointerCheck < 240) return;
  lastPointerCheck = now;
  if (now < mouseMeteorReadyAt) return;
  const metrics = getMetrics();
  const x = event.clientX;
  const y = event.clientY;
  const sideCapable = metrics.left >= 96 && metrics.width - metrics.right >= 96;
  const inLeft = sideCapable && x > 0 && x < metrics.left - 14 && y > 0 && y < metrics.height - 8;
  const inRight = sideCapable && x > metrics.right + 14 && x < metrics.width && y > 0 && y < metrics.height - 8;
  const inTop = y >= 0 && y <= 10;
  if (!inLeft && !inRight && !inTop) return;

  const zoneSlots = inLeft ? [0, 1, 2] : inRight ? [3, 4, 5] : [6, 7];
  const candidates = zoneSlots.filter((id) => !recentSlots.includes(id));
  if (!candidates.length) return;
  const slotIndex = candidates[Math.floor(Math.random() * candidates.length)];
  const originX = inLeft
    ? clamp(x + 6, 6, metrics.left - 18)
    : inRight
      ? clamp(x - 6, metrics.right + 18, metrics.width - 6)
      : clamp(x, 8, metrics.width - 8);
  const originY = inTop ? clamp(y, 3, 8) : clamp(y, 16, metrics.height - 12);
  const record = fireMeteor({ slotId: slotIndex, origin: { x: originX, y: originY }, subtle: true });
  if (record) {
    mouseMeteorCount += 1;
    mouseMeteorReadyAt = now + 18000 + Math.random() * 7000;
  }
}

function armRefreshTimer() {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  if (document.hidden) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    refresh();
    armRefreshTimer();
  }, 60000);
}

function refresh(instant = false) {
  const now = new Date();
  const snapshot = computeState(now, instant);
  runtime = snapshot;
  ensureMeteorScheduler(false);
  return getState();
}

function onVisibilityChange() {
  if (document.hidden) {
    if (refreshTimer !== null) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
    clearMeteorTimers();
    meteorSchedulerKey = "";
    return;
  }
  refresh();
  armRefreshTimer();
  ensureMeteorScheduler(true);
}

function onReducedMotionChange() {
  if (isReducedMotion()) {
    clearMeteorTimers();
    meteorSchedulerKey = "";
    meteorEls.forEach((el) => el.classList.remove("is-flying"));
    return;
  }
  ensureMeteorScheduler(true);
}

function onThemeChange() {
  refresh();
}

function getState() {
  if (!runtime) return null;
  const ctx = getMeteorContext();
  return {
    timezone: runtime.timezone,
    geoSource: runtime.geoSource,
    lat: runtime.lat,
    lon: runtime.lon,
    utcOffsetHours: runtime.utcOffsetHours,
    dateKey: runtime.dateKey,
    nowIso: runtime.nowIso,
    solarElevation: runtime.solarElevation,
    solarNoonMin: runtime.solarNoonMin,
    sunriseMin: runtime.sunriseMin,
    sunsetMin: runtime.sunsetMin,
    civilDawnMin: runtime.civilDawnMin,
    civilDuskMin: runtime.civilDuskMin,
    phase: runtime.phase,
    subphase: runtime.subphase,
    isNight: runtime.isNight,
    deepNight: runtime.deepNight,
    theme: runtime.theme,
    forced: runtime.forced,
    eclipse: runtime.eclipse,
    shower: runtime.shower,
    footerNote: runtime.footerNote,
    paletteIndex: runtime.paletteIndex,
    paletteName: runtime.paletteName,
    washKey: runtime.washKey,
    timers: {
      refresh: refreshTimer !== null,
      meteor: meteorTimer !== null,
      meteorExtra: meteorExtraTimer !== null
    },
    meteorAllowed: ctx.allowed,
    meteorMode: ctx.mode,
    meteorInterval: ctx.mode === "shower" ? [5000, 9000] : [18000, 28000],
    recentSlots: recentSlots.slice(),
    mouseMeteorCount,
    mouseCooldownRemainingMs: Math.max(0, Math.round(mouseMeteorReadyAt - performance.now())),
    reducedMotion: isReducedMotion(),
    hidden: Boolean(document.hidden)
  };
}

export function initSky() {
  skyLayer = document.getElementById("sky-layer");
  if (!skyLayer) return;
  washLayers = Array.from(skyLayer.querySelectorAll(".sky-wash"));
  footerNote = document.getElementById("sky-footer-note");
  meteorEls = Array.from(skyLayer.querySelectorAll(".sky-meteor"));
  forcedSky = readSkyParam();

  skyLayer.style.setProperty(
    "--sky-stars-dark-image",
    buildStarSvg({ count: 84, seed: 20261217, minR: 0.45, maxR: 1.25, minOpacity: 0.16, maxOpacity: 0.7, warmRatio: 0.32 })
  );
  skyLayer.style.setProperty(
    "--sky-stars-light-image",
    buildStarSvg({ count: 24, seed: 20261218, minR: 0.55, maxR: 1.05, minOpacity: 0.35, maxOpacity: 0.72, warmRatio: 0.2 })
  );

  meteorEls.forEach((el) => {
    el.addEventListener("animationend", () => el.classList.remove("is-flying"));
  });

  window.addEventListener("sysyqy:themechange", onThemeChange);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  if (reducedMedia) {
    if (reducedMedia.addEventListener) reducedMedia.addEventListener("change", onReducedMotionChange);
    else if (reducedMedia.addListener) reducedMedia.addListener(onReducedMotionChange);
  }

  root.classList.add("sky-initial");
  refresh(true);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => root.classList.remove("sky-initial"));
  });
  armRefreshTimer();

  window.__sky = {
    refresh: () => refresh(),
    getState,
    fireMeteor: (options) => fireMeteor(options || {}),
    getPaletteForDate,
    getRecentMeteors: () => recentMeteors.slice(),
    getMetrics,
    getSlots: () => SLOT_IDS.slice(),
    getEclipseTables: () => ({
      solar: SOLAR_TABLE.map((item) => ({ ...item })),
      lunar: LUNAR_TABLE.map((item) => ({ ...item })),
      counts: {
        solar: SOLAR_TABLE.length,
        lunar: LUNAR_TABLE.length,
        solarLocalDates: SOLAR_LOCAL_MAP.size,
        lunarLocalDates: LUNAR_LOCAL_MAP.size
      }
    })
  };
}