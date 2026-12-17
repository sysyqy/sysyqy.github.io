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

/* 浅色入夜：压暗一点的雾蓝灰夜色，卡片和顶栏跟着带一点淡暗，不再刺白 */
const LIGHT_NIGHT_GRADIENT =
  "radial-gradient(78% 52% at 84% 8%, rgba(236,244,253,0.5) 0%, rgba(188,205,226,0.28) 36%, transparent 68%), " +
  "radial-gradient(86% 56% at 12% 98%, rgba(176,196,220,0.42) 0%, transparent 70%), " +
  "linear-gradient(180deg, #c6d2e2 0%, #ccd7e5 50%, #d6dfeb 100%)";

/* 深色白昼：偏冷的午夜蓝灰，保留一点暖炭底 */
const DARK_DAY_GRADIENT =
  "radial-gradient(96% 58% at 50% 108%, rgba(118,104,86,0.16) 0%, transparent 66%), " +
  "radial-gradient(74% 50% at 8% 0%, rgba(54,76,112,0.16) 0%, transparent 72%), " +
  "linear-gradient(180deg, #10151f 0%, #0e131c 54%, #171614 100%)";

/* 深色星夜：清透午夜蓝黑过渡到暖炭黑，给银河和清晰星点留出纵深 */
const DARK_DEEP_GRADIENT =
  "radial-gradient(96% 56% at 50% 112%, rgba(88,78,68,0.32) 0%, transparent 64%), " +
  "radial-gradient(72% 50% at 8% 0%, rgba(36,56,92,0.28) 0%, transparent 72%), " +
  "linear-gradient(180deg, #070b14 0%, #0b111d 50%, #181615 100%)";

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
  "dawn", "noon", "dusk", "night", "geminids", "solar-eclipse", "lunar-eclipse",
  "light-night", "full-moon", "crescent", "milkyway"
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

function mod360(deg) {
  const v = deg % 360;
  return v < 0 ? v + 360 : v;
}

function normalizeDeg(deg) {
  let v = (deg + 180) % 360;
  if (v < 0) v += 360;
  return v - 180;
}

/* 三档大小锐利星点：小星、中星、亮星各自独立半径与透明度，不用低对比噪点堆灰尘 */
function buildStarSvg({ seed, width = 1440, height = 900 }) {
  const rand = mulberry32(seed);
  const circles = [];
  const tiers = [
    { count: 190, minR: 0.55, maxR: 0.78, minO: 0.36, maxO: 0.54 },
    { count: 68, minR: 0.92, maxR: 1.18, minO: 0.62, maxO: 0.8 },
    { count: 24, minR: 1.42, maxR: 1.88, minO: 0.84, maxO: 0.98 }
  ];
  tiers.forEach((tier) => {
    for (let i = 0; i < tier.count; i += 1) {
      const x = (rand() * width).toFixed(1);
      const y = (rand() * height).toFixed(1);
      const r = (tier.minR + rand() * (tier.maxR - tier.minR)).toFixed(2);
      const opacity = (tier.minO + rand() * (tier.maxO - tier.minO)).toFixed(2);
      const colorRoll = rand();
      const color = colorRoll < 0.22 ? "#f0e7d8" : colorRoll < 0.62 ? "#dce8ff" : "#ffffff";
      circles.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" fill-opacity="${opacity}"/>`);
    }
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice">${circles.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/* 离屏 Canvas 银河烘焙：银道面 FBM 云气 + 暗尘埃裂谷 + Box-Muller 高斯星海。
   只在初始化与尺寸变化时算一次；之后只由 CSS transform 缓慢调整倾角，滚动零重绘 */
const GALAXY_SEED = 20261219;
const GALAXY_STAR_TARGET = 2300;

function hashLattice(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hashLattice(ix, iy, seed);
  const b = hashLattice(ix + 1, iy, seed);
  const c = hashLattice(ix, iy + 1, seed);
  const d = hashLattice(ix + 1, iy + 1, seed);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2D(x, y, octaves, seed) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o += 1) {
    sum += amp * valueNoise2D(x * freq, y * freq, seed + o * 1013);
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function smooth01(a, b, v) {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

function galaxyAxisY(u) {
  return 0.5 + 0.045 * Math.sin(u * 3.15 + 0.35) + 0.02 * Math.sin(u * 8.4 - 0.8);
}

function pickStarSpectrumIndex(rand) {
  const t = rand();
  if (t < 0.22) return 0;
  if (t < 0.38) return 1;
  if (t < 0.80) return 2;
  if (t < 0.94) return 3;
  return 4;
}

function paintGalaxyNebula(data, nw, nh, colEdge, colCy, colSigma, colCore, colRift1, colRift2) {
  for (let y = 0; y < nh; y += 1) {
    const v = (y + 0.5) / nh;
    for (let x = 0; x < nw; x += 1) {
      const edge = colEdge[x];
      const idx = (y * nw + x) * 4;
      if (edge <= 0.001) continue;

      const u = (x + 0.5) / nw;
      const warpA = Math.sin(v * 9.2 + u * 3.1 + 0.4) * 0.34 + Math.sin(v * 17.5 - u * 4.7 + 1.1) * 0.16;
      const warpB = Math.sin(v * 8.7 - u * 2.4 + 2.2) * 0.34 + Math.sin(v * 16.1 + u * 5.3 + 0.3) * 0.16;
      /* 云气沿银道面横向拉长，再切开明暗块，避免整片均匀灰雾 */
      const cloudRaw = fbm2D(u * 2.9 + warpA * 1.45, v * 5.2 + warpB * 1.7, 3, 307);
      const cloud = smooth01(0.41, 0.69, cloudRaw);

      const cy = colCy[x];
      const sigma = colSigma[x];
      const dy = (v - cy) / sigma;
      const dy2 = dy * dy;
      const env = Math.exp(-dy2 * 1.35);
      const core = colCore[x] * Math.exp(-dy2 * 0.9025);
      const density = env * (0.055 + 0.945 * cloud) * (0.42 + 0.58 * core) + core * (0.1 + 0.24 * cloud);
      const alpha = clamp(density * 0.62, 0, 0.62);

      /* 暗星云大裂谷：扭曲高频 FBM 脊线沿银道中轴吸收云气，刻出不规则暗带 */
      const riftWarp = fbm2D(u * 5.7 + warpB * 1.1, v * 5.1 + warpA * 0.85, 2, 419);
      const ridge = 1 - Math.abs(riftWarp * 2 - 1);
      const ridgeShape = smooth01(0.48, 0.78, ridge);
      const r1 = (v - (colRift1[x] + warpA * 0.012)) / (sigma * 0.27);
      const r2 = (v - (colRift2[x] + warpB * 0.01)) / (sigma * 0.19);
      const rift = clamp((Math.max(Math.exp(-r1 * r1), Math.exp(-r2 * r2) * 0.7) * ridgeShape - 0.035) * 1.55, 0, 1);
      const finalAlpha = alpha * (1 - 0.96 * rift);

      const coolMix = clamp(cloud * 0.8 + (1 - Math.min(1, Math.abs(dy))) * 0.1, 0, 1);
      let r = 180 + coolMix * 42;
      let g = 202 + coolMix * 32;
      let b = 234 + coolMix * 16;
      /* 银心只加一点克制的暖尘埃色，范围局限在中轴附近 */
      const warm = clamp(core * 0.55 + (u > 0.34 && u < 0.6 ? core * cloudRaw * 0.3 : 0), 0, 0.38);
      r += (244 - r) * warm;
      g += (225 - g) * warm;
      b += (196 - b) * warm;

      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = finalAlpha * 255;
    }
  }
}

function bakeGalaxyCanvas(canvas, width, height) {
  const t0 = performance.now();
  const low = document.createElement("canvas");
  const pixelBudget = 9000;
  const nw = Math.max(64, Math.round(Math.sqrt((pixelBudget * width) / height)));
  const nh = Math.max(64, Math.round((nw * height) / width));
  low.width = nw;
  low.height = nh;
  const lowCtx = low.getContext("2d", { alpha: true });
  const img = lowCtx.createImageData(nw, nh);
  const data = img.data;

  /* 逐列预计算轴上位置与核心项，像素循环里只保留噪声和包络 */
  const colEdge = new Float32Array(nw);
  const colCy = new Float32Array(nw);
  const colSigma = new Float32Array(nw);
  const colCore = new Float32Array(nw);
  const colRift1 = new Float32Array(nw);
  const colRift2 = new Float32Array(nw);
  for (let x = 0; x < nw; x += 1) {
    const u = (x + 0.5) / nw;
    colEdge[x] = smooth01(0.015, 0.16, u) * smooth01(0.015, 0.16, 1 - u);
    const cy = galaxyAxisY(u);
    colCy[x] = cy;
    const coreFactor = Math.exp(-Math.pow((u - 0.47) / 0.26, 2));
    colSigma[x] = 0.054 + 0.026 * coreFactor;
    colCore[x] = Math.exp(-Math.pow((u - 0.46) / 0.085, 2));
    colRift1[x] = cy + 0.034 * Math.sin(u * 12.2) + 0.014 * Math.sin(u * 29 + 1.4);
    colRift2[x] = colRift1[x] - 0.028 + 0.02 * Math.sin(u * 19 + 1.8);
  }

  paintGalaxyNebula(data, nw, nh, colEdge, colCy, colSigma, colCore, colRift1, colRift2);
  lowCtx.putImageData(img, 0, 0);
  const tLow = performance.now();

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: true });
  ctx.globalCompositeOperation = "source-over";
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "low";
  ctx.drawImage(low, 0, 0, width, height);
  const tDraw = performance.now();

  /* 沿银道面用 Box-Muller 正态分布撒锐利星点：中轴密、两侧渐疏 */
  const rand = mulberry32(GALAXY_SEED);
  const starColors = ["184,210,255", "222,234,255", "255,255,255", "255,242,216", "255,224,180"];
  const opacityLevels = [0.52, 0.68, 0.82, 0.94];
  const buckets = Array.from({ length: starColors.length * opacityLevels.length }, () => []);
  let placed = 0;
  let attempts = 0;
  while (placed < GALAXY_STAR_TARGET && attempts < 5200) {
    attempts += 1;
    const u = 0.02 + rand() * 0.96;
    const cy = galaxyAxisY(u);
    const coreFactor = Math.exp(-Math.pow((u - 0.47) / 0.24, 2));
    const sigma = 0.052 + 0.026 * coreFactor;
    const u1 = Math.max(1e-6, rand());
    const u2 = rand();
    const gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    if (Math.abs(gauss) > 2.5) continue;
    const v = cy + gauss * sigma * 0.62;
    if (v < 0.015 || v > 0.985) continue;
    const riftCenter = cy + 0.034 * Math.sin(u * 12.2) + 0.014 * Math.sin(u * 29 + 1.4);
    const riftBand = Math.exp(-Math.pow((v - riftCenter) / (sigma * 0.24), 2));
    if (rand() < riftBand * 0.62) continue;
    const radius = 0.35 + Math.pow(rand(), 2.15) * 1.15;
    const opacity = 0.46 + rand() * 0.54;
    const colorIndex = pickStarSpectrumIndex(rand);
    const opacityIndex = opacity < 0.62 ? 0 : opacity < 0.76 ? 1 : opacity < 0.9 ? 2 : 3;
    buckets[colorIndex * opacityLevels.length + opacityIndex].push(u * width, v * height, radius);
    placed += 1;
  }
  for (let ci = 0; ci < starColors.length; ci += 1) {
    for (let oi = 0; oi < opacityLevels.length; oi += 1) {
      const points = buckets[ci * opacityLevels.length + oi];
      if (!points.length) continue;
      ctx.fillStyle = `rgba(${starColors[ci]},${opacityLevels[oi]})`;
      ctx.beginPath();
      for (let k = 0; k < points.length; k += 3) {
        ctx.moveTo(points[k] + points[k + 2], points[k + 1]);
        ctx.arc(points[k], points[k + 1], points[k + 2], 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  /* 银道外的稀疏背景星：更暗、更少，用来打散“只有一条亮带”的假感 */
  const fieldRand = mulberry32(GALAXY_SEED ^ 0x9e3779b9);
  ctx.fillStyle = "rgba(206,220,255,0.34)";
  ctx.beginPath();
  for (let i = 0; i < 240; i += 1) {
    const a = fieldRand() * Math.PI * 2;
    const r = Math.sqrt(fieldRand()) * Math.min(width, height) * 0.48;
    const px = width * 0.5 + Math.cos(a) * r;
    const py = height * 0.5 + Math.sin(a) * r;
    const size = 0.35 + Math.pow(fieldRand(), 2) * 0.75;
    ctx.moveTo(px + size, py);
    ctx.arc(px, py, size, 0, Math.PI * 2);
  }
  ctx.fill();

  galaxyBakeCount += 1;
  const tEnd = performance.now();
  const elapsed = tEnd - t0;
  galaxyBake = {
    ms: Math.round(elapsed * 100) / 100,
    lowMs: Math.round((tLow - t0) * 100) / 100,
    drawMs: Math.round((tDraw - tLow) * 100) / 100,
    starsMs: Math.round((tEnd - tDraw) * 100) / 100,
    lowWidth: nw,
    lowHeight: nh,
    width,
    height,
    stars: placed,
    bakes: galaxyBakeCount,
    bakedAt: new Date().toISOString()
  };
  canvas.dataset.bakeMs = String(galaxyBake.ms);
  canvas.dataset.stars = String(placed);
  return galaxyBake;
}

function ensureGalaxyCanvas() {
  if (!skyLayer) return null;
  const canvas = skyLayer.querySelector(".sky-galaxy-canvas");
  if (!canvas) return null;
  const width = Math.max(0, Math.round(canvas.clientWidth || 0));
  const height = Math.max(0, Math.round(canvas.clientHeight || 0));
  if (width < 8 || height < 8) return galaxyBake;
  if (galaxyBake && galaxyBake.width === width && galaxyBake.height === height && canvas.width === width && canvas.height === height) {
    return galaxyBake;
  }
  return bakeGalaxyCanvas(canvas, width, height);
}

/* 低精度 Meeus 月球黄经/黄纬 + 月相角 + 地平坐标，足够还原真实月相与升落 */
const MOON_LON_TERMS = [
  [6288774, 0, 0, 1, 0], [1274027, 2, 0, -1, 0], [658314, 2, 0, 0, 0], [213618, 0, 0, 2, 0],
  [-185116, 0, 1, 0, 0], [-114332, 0, 0, 0, 2], [58793, 2, 0, -2, 0], [57066, 2, -1, -1, 0],
  [53322, 2, 0, 1, 0], [45758, 2, -1, 0, 0], [-40923, 0, 1, -1, 0], [-34720, 1, 0, 0, 0],
  [-30383, 0, 1, 1, 0], [15327, 2, 0, 0, -2], [-12528, 0, 0, 1, 2], [10980, 0, 0, 1, -2],
  [10675, 4, 0, -1, 0], [10034, 0, 0, 3, 0], [8548, 4, 0, -2, 0], [-7888, 2, 1, -1, 0],
  [-6766, 2, 1, 0, 0], [-5163, 1, 0, -1, 0], [4987, 1, 1, 0, 0], [4036, 2, -1, 1, 0],
  [3994, 2, 0, 2, 0], [3861, 4, 0, 0, 0], [3665, 2, 0, -3, 0], [-2689, 0, 1, -2, 0],
  [-2602, 2, 0, -1, 2], [2390, 2, -1, -2, 0], [-2348, 1, 0, 1, 0], [2236, 2, -2, 0, 0],
  [-2120, 0, 1, 2, 0], [-2069, 0, 2, 0, 0], [2048, 2, -2, -1, 0], [-1773, 2, 0, 1, -2],
  [-1595, 2, 0, 0, 2], [1215, 4, -1, -1, 0], [-1110, 0, 0, 2, 2], [-892, 3, 0, -1, 0],
  [-810, 2, 1, 1, 0], [759, 4, -1, -2, 0], [-713, 0, 2, -1, 0], [-700, 2, 2, -1, 0],
  [691, 2, 1, -2, 0], [596, 2, 0, -1, -2], [549, 4, 0, 1, 0], [537, 0, 0, 4, 0],
  [520, 4, -1, 0, 0], [-487, 1, 0, -2, 0], [-399, 2, 1, 0, -2], [-381, 0, 0, 2, -2],
  [351, 1, 1, 1, 0], [-340, 3, 0, -2, 0], [330, 4, 0, -3, 0], [327, 2, -1, 2, 0],
  [-323, 0, 2, 1, 0], [299, 2, -1, 1, 0], [294, 2, 0, 2, 0]
];

const MOON_LAT_TERMS = [
  [5128122, 0, 0, 0, 1], [280602, 0, 0, 1, 1], [277693, 0, 0, 1, -1], [173237, 2, 0, 0, -1],
  [55413, 2, 0, -1, 1], [46271, 2, 0, -1, -1], [32573, 2, 0, 0, 1], [17198, 0, 0, 2, 1],
  [9266, 2, 0, 1, -1], [8822, 0, 0, 2, -1], [8216, 2, -1, 0, -1], [4324, 2, 0, -2, -1],
  [4200, 2, 0, 1, 1], [-3359, 2, 1, 0, -1], [2463, 2, -1, -1, 1], [2211, 2, -1, 0, 1],
  [2065, 2, -1, -1, -1], [-1870, 0, 1, -1, -1], [1828, 4, 0, -1, -1], [-1794, 0, 1, 0, 1],
  [-1749, 0, 0, 0, 3], [-1565, 0, 1, -1, 1], [-1491, 1, 0, 0, 1], [-1475, 0, 1, 1, 1],
  [-1410, 0, 1, 1, -1], [-1344, 0, 1, 0, -1], [-1335, 1, 0, 0, -1], [1107, 0, 0, 3, 1],
  [1021, 4, 0, 0, -1], [833, 4, 0, -1, 1], [777, 0, 0, 1, -3], [671, 4, 0, -2, 1],
  [607, 2, 0, 0, -3], [596, 2, 0, 2, -1], [491, 2, -1, 1, -1], [-451, 2, 0, -2, 1],
  [439, 0, 0, 3, -1], [422, 2, 0, 2, 1], [421, 2, 0, -3, -1], [-366, 2, 1, -1, 1],
  [-351, 2, 1, 0, 1], [331, 4, 0, 0, 1], [315, 2, -1, 1, 1], [302, 0, 0, -1, -1]
];

function classifyMoonPhase(elongDeg) {
  if (elongDeg < 8 || elongDeg > 352) return "新月";
  if (elongDeg < 82) return "蛾眉月";
  if (elongDeg < 98) return "上弦月";
  if (elongDeg < 172) return "盈凸月";
  if (elongDeg < 188) return "满月";
  if (elongDeg < 262) return "亏凸月";
  if (elongDeg < 278) return "下弦月";
  return "残月";
}

function eclipticToEquatorial(lambdaDeg, betaDeg, epsRad) {
  const lam = lambdaDeg * RAD;
  const beta = betaDeg * RAD;
  const sinDec = clamp(
    Math.sin(beta) * Math.cos(epsRad) + Math.cos(beta) * Math.sin(epsRad) * Math.sin(lam),
    -1,
    1
  );
  const dec = Math.asin(sinDec);
  const ra = mod360(
    Math.atan2(
      Math.sin(lam) * Math.cos(epsRad) - Math.tan(beta) * Math.sin(epsRad),
      Math.cos(lam)
    ) / RAD
  );
  return { ra, dec };
}

function equatorialToAltAz(raDeg, decRad, latDeg, lstDeg) {
  const latRad = latDeg * RAD;
  const haRad = normalizeDeg(lstDeg - raDeg) * RAD;
  const sinAlt = clamp(
    Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad),
    -1,
    1
  );
  const altRad = Math.asin(sinAlt);
  const cosAlt = Math.cos(altRad);
  let az;
  if (cosAlt < 1e-6) {
    az = 180;
  } else {
    const sinAz = -Math.sin(haRad) * Math.cos(decRad) / cosAlt;
    const cosAz = (Math.sin(decRad) - Math.sin(latRad) * sinAlt) / (Math.cos(latRad) * cosAlt);
    az = mod360(Math.atan2(sinAz, cosAz) / RAD);
  }
  return { altitude: altRad / RAD, azimuth: az };
}

function computeLunar(date, lat, lon) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const T = d / 36525.0;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  const Lp = 218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538841 - T4 / 65194000;
  const D = 297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545868 - T4 / 113065000;
  const M = 357.5291092 + 35999.0502909 * T - 0.0001536 * T2 + T3 / 24490000;
  const Mp = 134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69699 - T4 / 14712000;
  const F = 93.2720950 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3526000 + T4 / 863310000;
  const E = 1 - 0.002516 * T - 0.0000074 * T2;

  let sumL = 0;
  for (let i = 0; i < MOON_LON_TERMS.length; i += 1) {
    const term = MOON_LON_TERMS[i];
    const arg = (term[1] * D + term[2] * M + term[3] * Mp + term[4] * F) * RAD;
    sumL += term[0] * Math.pow(E, Math.abs(term[2])) * Math.sin(arg);
  }
  let sumB = 0;
  for (let i = 0; i < MOON_LAT_TERMS.length; i += 1) {
    const term = MOON_LAT_TERMS[i];
    const arg = (term[1] * D + term[2] * M + term[3] * Mp + term[4] * F) * RAD;
    sumB += term[0] * Math.pow(E, Math.abs(term[2])) * Math.sin(arg);
  }

  const lambdaMoon = mod360(Lp + sumL / 1e6);
  const betaMoon = sumB / 1e6;

  const sunL0 = mod360(280.46646 + 36000.76983 * T + 0.0003032 * T2);
  const sunM = (357.52911 + 35999.05029 * T - 0.0001537 * T2) * RAD;
  const sunC =
    (1.914602 - 0.004817 * T - 0.000014 * T2) * Math.sin(sunM) +
    (0.019993 - 0.000101 * T) * Math.sin(2 * sunM) +
    0.000289 * Math.sin(3 * sunM);
  const lambdaSun = mod360(sunL0 + sunC);
  const elongation = mod360(lambdaMoon - lambdaSun);
  const cosElong = Math.cos(elongation * RAD);
  const illumination = clamp((1 - cosElong) / 2, 0, 1);
  const phaseFraction = elongation / 360;
  const ageDays = phaseFraction * 29.530588853;

  const eps = (23.4392911 - 0.0130042 * T) * RAD;
  const eq = eclipticToEquatorial(lambdaMoon, betaMoon, eps);
  const gmst = mod360(280.46061837 + 360.98564736629 * d + 0.000387933 * T2 - T3 / 38710000);
  const lst = mod360(gmst + lon);
  const horiz = equatorialToAltAz(eq.ra, eq.dec, lat, lst);

  return {
    julianDay: jd,
    lst,
    lambdaMoon,
    betaMoon,
    lambdaSun,
    elongation,
    phaseFraction,
    ageDays,
    illumination,
    waxing: elongation < 180,
    phaseName: classifyMoonPhase(elongation),
    ra: eq.ra,
    dec: eq.dec / RAD,
    altitude: horiz.altitude,
    azimuth: horiz.azimuth
  };
}

/* 银道面：按北银极方位角求相对地平倾角，并把可见银道弧段的重心映射成页面偏移 */
const GAL_RA = 192.85948;
const GAL_DEC = 27.12825;
const GAL_L_NCP = 122.93192;

function galacticToEquatorial(lDeg, bDeg = 0) {
  const lg = lDeg * RAD;
  const bg = bDeg * RAD;
  const ngpDec = GAL_DEC * RAD;
  const offset = GAL_L_NCP * RAD - lg;
  const sinDec = clamp(
    Math.sin(bg) * Math.sin(ngpDec) + Math.cos(bg) * Math.cos(ngpDec) * Math.cos(offset),
    -1,
    1
  );
  const dec = Math.asin(sinDec);
  const y = Math.cos(bg) * Math.sin(offset);
  const x = Math.sin(bg) * Math.cos(ngpDec) - Math.cos(bg) * Math.sin(ngpDec) * Math.cos(offset);
  return { ra: mod360(GAL_RA + Math.atan2(y, x) / RAD), dec };
}

function computeGalaxy(date, lat, lon, metrics) {
  const jd = date.getTime() / 86400000 + 2440587.5;
  const d = jd - 2451545.0;
  const T = d / 36525.0;
  const gmst = mod360(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - (T * T * T) / 38710000);
  const lst = mod360(gmst + lon);

  const ngpHoriz = equatorialToAltAz(GAL_RA, GAL_DEC * RAD, lat, lst);
  // 宽幅页面把银道面随恒星时转动的节律映射为 ±28° 斜掠角，避免正竖线挡住内容
  const angle = 28 * Math.sin((lst - 40) * RAD);
  const rawTilt = normalizeDeg(ngpHoriz.azimuth);

  let maxAlt = -90;
  let sumAlt = 0;
  let sumSinAz = 0;
  let sumCosAz = 0;
  let count = 0;
  for (let l = 0; l < 360; l += 4) {
    const eq = galacticToEquatorial(l, 0);
    const horiz = equatorialToAltAz(eq.ra, eq.dec, lat, lst);
    if (horiz.altitude > maxAlt) maxAlt = horiz.altitude;
    if (horiz.altitude > -4) {
      const weight = 0.35 + clamp((horiz.altitude + 4) / 60, 0, 1) * 0.9;
      sumAlt += horiz.altitude * weight;
      sumSinAz += Math.sin(horiz.azimuth * RAD) * weight;
      sumCosAz += Math.cos(horiz.azimuth * RAD) * weight;
      count += weight;
    }
  }
  const meanAlt = count > 0 ? sumAlt / count : 0;
  const meanAz = count > 0 ? mod360(Math.atan2(sumSinAz, sumCosAz) / RAD) : 0;

  const xShift = clamp(-Math.sin(meanAz * RAD) * metrics.width * 0.055, -metrics.width * 0.085, metrics.width * 0.085);
  const yShift = clamp(-(meanAlt - 38) / 90, -0.12, 0.14) * metrics.height;

  return {
    julianDay: jd,
    lst,
    angle: Number(angle.toFixed(2)),
    rawTilt: Number(rawTilt.toFixed(1)),
    x: Number(xShift.toFixed(1)),
    y: Number(yShift.toFixed(1)),
    maxAltitude: Number(maxAlt.toFixed(1)),
    meanAltitude: Number(meanAlt.toFixed(1)),
    meanAzimuth: Number(meanAz.toFixed(1)),
    ngpAltitude: Number(ngpHoriz.altitude.toFixed(1)),
    ngpAzimuth: Number(ngpHoriz.azimuth.toFixed(1))
  };
}

function moonLitPath(elongationDeg, forceFull) {
  if (forceFull || Math.cos(elongationDeg * RAD) <= -0.9995) {
    return "M 16 60 A 44 44 0 1 0 104 60 A 44 44 0 1 0 16 60 Z";
  }
  const cosElong = Math.cos(elongationDeg * RAD);
  const illumination = (1 - cosElong) / 2;
  if (illumination < 0.003) return "";
  const rx = Math.max(0.25, Math.abs(cosElong) * 44);
  if (elongationDeg < 180) {
    return `M 60 16 A 44 44 0 0 1 60 104 A ${rx.toFixed(2)} 44 0 0 ${cosElong >= 0 ? 0 : 1} 60 16 Z`;
  }
  return `M 60 16 A 44 44 0 0 0 60 104 A ${rx.toFixed(2)} 44 0 0 ${cosElong >= 0 ? 1 : 0} 60 16 Z`;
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
  let pool = valid;
  if (sideCapable && random() < 0.82) {
    pool = [0, 1, 2, 3, 4, 5];
  }
  let candidates = pool.filter((id) => !recentSlots.includes(id));
  if (!candidates.length && pool.length > 1) {
    const last = recentSlots[recentSlots.length - 1];
    candidates = pool.filter((id) => id !== last);
  }
  if (!candidates.length) candidates = pool.length ? pool : valid;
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
let galaxyCanvas = null;
let galaxyBake = null;
let galaxyBakeCount = 0;
let washLayers = [];
let activeWash = 0;
let currentWashKey = "";
let footerNote = null;
let moonEl = null;
let moonLitPathEl = null;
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
let meteorHistory = [];
let meteorPendingBurst = 0;
let meteorQuietNext = false;
let meteorFirstShot = true;
let meteorFirstDelayMs = null;
let meteorLastDelayMs = null;
let meteorScheduledMode = "";
const METEOR_WINDOW_MS = 60000;
const METEOR_CAP_NORMAL = 4;
const METEOR_CAP_SHOWER = 4;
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

function computeMoonLayout(altitude, azimuth, metrics) {
  const compact = metrics.width < 900;
  const size = compact ? (metrics.width < 420 ? 68 : 78) : metrics.width < 1280 ? 96 : 112;
  if (compact) {
    // 手机端导航与首屏卡片间距很窄，月亮放在首屏卡片右上方的留白里，避免压在导航下缘
    return {
      x: Math.round(metrics.width * 0.82),
      y: Math.round(clamp(metrics.height * (0.245 - (altitude / 90) * 0.06), 186, 252)),
      size
    };
  }
  const westSide = azimuth >= 180;
  const margin = clamp(metrics.width * 0.062, 66, 118);
  const x = westSide ? margin : metrics.width - margin;
  const k = clamp((altitude + 4) / 84, 0, 1);
  const y = clamp(metrics.height * (0.78 - k * 0.58), 108, metrics.height * 0.82);
  return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, size };
}

function applyMoon(moonState) {
  if (!moonEl) return;
  moonEl.style.setProperty("--moon-x", `${moonState.x}px`);
  moonEl.style.setProperty("--moon-y", `${moonState.y}px`);
  moonEl.style.setProperty("--moon-size", `${moonState.size}px`);
  moonEl.style.setProperty("--moon-op", moonState.visible ? moonState.opacity.toFixed(2) : "0");
  moonEl.dataset.visible = moonState.visible ? "1" : "0";
  moonEl.dataset.phase = moonState.phaseName;
  moonEl.classList.toggle("is-eclipse", Boolean(moonState.eclipse));
  if (moonLitPathEl) moonLitPathEl.setAttribute("d", moonState.visible ? moonLitPath(moonState.elongation, moonState.full) : "");
}

function computeState(now, instant = false) {
  const theme = themeNow();
  const tz = resolveTimezone(now);
  const solar = computeSolar(now, tz.lat, tz.lon, tz.offsetHours);
  const metrics = getMetrics();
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
  } else if (forced === "light-night") {
    phase = "night";
    subphase = "deep-night";
    isNight = true;
    isDeep = theme === "dark";
  } else if (
    forced === "night" ||
    forced === "geminids" ||
    forced === "lunar-eclipse" ||
    forced === "full-moon" ||
    forced === "crescent" ||
    forced === "milkyway"
  ) {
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
    if (isNight) {
      gradient = DARK_DEEP_GRADIENT;
      washKey = "dark-deep";
    } else {
      gradient = DARK_DAY_GRADIENT;
      washKey = "dark-day";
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

  const lunar = computeLunar(now, tz.lat, tz.lon);
  let moonElongation = lunar.elongation;
  let moonAltitude = lunar.altitude;
  let moonAzimuth = lunar.azimuth;
  let forceMoonVisible = false;
  let forceFull = false;
  let moonPreview = "";

  if (forced === "full-moon") {
    moonElongation = 180;
    forceFull = true;
    forceMoonVisible = true;
    moonAltitude = 34;
    moonAzimuth = 128;
    moonPreview = "full-moon";
  } else if (forced === "crescent") {
    moonElongation = 52;
    forceMoonVisible = true;
    moonAltitude = 30;
    moonAzimuth = 126;
    moonPreview = "crescent";
  } else if (forced === "lunar-eclipse") {
    moonElongation = 180;
    forceFull = true;
    forceMoonVisible = true;
    moonAltitude = 32;
    moonAzimuth = 124;
    moonPreview = "lunar-eclipse";
  } else if (forced === "light-night") {
    forceMoonVisible = true;
    moonAltitude = 26;
    moonAzimuth = 136;
    moonPreview = "light-night";
  }

  const cosElong = Math.cos(moonElongation * RAD);
  const moonIllumination = forceFull ? 1 : clamp((1 - cosElong) / 2, 0, 1);
  const moonPhaseName = forceFull
    ? "满月"
    : forced === "crescent"
      ? "蛾眉月"
      : classifyMoonPhase(moonElongation);
  const moonIsEclipse = event.eclipse === "lunar" || forced === "lunar-eclipse";
  let moonVisible = false;
  if (event.eclipse !== "solar") {
    if (forceMoonVisible) {
      moonVisible = true;
    } else if (isNight && moonAltitude > -0.5) {
      moonVisible = true;
    }
  }
  const moonLayout = computeMoonLayout(moonAltitude, moonAzimuth, metrics);
  const moonOpacity = theme === "light" ? 0.92 : 1;
  const moonState = {
    visible: moonVisible,
    preview: moonPreview,
    altitude: Number(moonAltitude.toFixed(2)),
    azimuth: Number(moonAzimuth.toFixed(2)),
    altitudeReal: Number(lunar.altitude.toFixed(2)),
    azimuthReal: Number(lunar.azimuth.toFixed(2)),
    elongation: Number(moonElongation.toFixed(2)),
    illumination: Number(moonIllumination.toFixed(3)),
    phaseName: moonPhaseName,
    ageDays: Number((moonElongation / 360 * 29.530588853).toFixed(2)),
    waxing: moonElongation < 180,
    lunarDay: Number(lunar.ageDays.toFixed(2)),
    eclipse: moonIsEclipse,
    full: forceFull,
    opacity: moonVisible ? moonOpacity : 0,
    x: moonLayout.x,
    y: moonLayout.y,
    size: moonLayout.size,
    lst: Number(lunar.lst.toFixed(2))
  };

  const galaxy = computeGalaxy(now, tz.lat, tz.lon, metrics);
  let galaxyOp = 0;
  if (theme === "dark") {
    if (isNight) {
      if (forced === "milkyway") galaxyOp = 0.84;
      else if (forced === "full-moon") galaxyOp = 0.58;
      else if (forced === "lunar-eclipse") galaxyOp = 0.46;
      else if (forced === "crescent") galaxyOp = 0.76;
      else galaxyOp = clamp(0.52 + clamp((galaxy.maxAltitude + 10) / 80, 0, 1) * 0.28, 0.46, 0.8);
    } else if (forced !== "solar-eclipse") {
      galaxyOp = 0.2;
    }
  }
  const mode = theme === "dark"
    ? (isNight ? (isDeep ? "dark-deep" : "dark-night") : "dark-day")
    : (isNight ? "light-night" : phase);
  const starsOp = theme === "dark" ? (isDeep ? 0.96 : isNight ? 0.84 : 0.46) : 0;

  root.style.setProperty("--sky-galaxy-angle", `${galaxy.angle.toFixed(2)}deg`);
  root.style.setProperty("--sky-galaxy-x", `${galaxy.x.toFixed(1)}px`);
  root.style.setProperty("--sky-galaxy-y", `${galaxy.y.toFixed(1)}px`);
  root.style.setProperty("--sky-galaxy-op", galaxyOp.toFixed(2));
  root.style.setProperty("--sky-stars-dark-op", starsOp.toFixed(2));
  applyMoon(moonState);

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
    mode,
    forced,
    eclipse: event.eclipse,
    shower: event.shower,
    footerNote: event.label,
    paletteIndex: palette.index,
    paletteName: palette.name,
    washKey,
    gradient,
    lunar: {
      ageDays: Number(lunar.ageDays.toFixed(2)),
      illumination: Number(lunar.illumination.toFixed(3)),
      phaseName: lunar.phaseName,
      elongation: Number(lunar.elongation.toFixed(2)),
      altitude: Number(lunar.altitude.toFixed(2)),
      azimuth: Number(lunar.azimuth.toFixed(2)),
      lst: Number(lunar.lst.toFixed(2)),
      waxing: lunar.waxing
    },
    moon: moonState,
    galaxy: { ...galaxy, opacity: Number(galaxyOp.toFixed(2)) }
  };

  root.setAttribute("data-sky-phase", phase);
  root.setAttribute("data-sky-subphase", subphase);
  root.setAttribute("data-sky-night", isNight ? "1" : "0");
  root.setAttribute("data-sky-deep", isDeep ? "1" : "0");
  root.setAttribute("data-sky-mode", mode);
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
  const forced = runtime.forced;
  const dark = runtime.theme === "dark";
  let allowed = false;
  if (forced === "geminids") {
    allowed = dark;
  } else if (forced === "night" || forced === "lunar-eclipse" || forced === "full-moon" || forced === "crescent" || forced === "milkyway") {
    allowed = dark;
  } else if (forced === "light-night" || forced === "dawn" || forced === "noon" || forced === "dusk" || forced === "solar-eclipse") {
    allowed = false;
  } else {
    allowed = dark && runtime.isNight;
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

function pruneMeteorHistory(now = Date.now()) {
  meteorHistory = meteorHistory.filter((t) => now - t < METEOR_WINDOW_MS);
  return meteorHistory.length;
}

function meteorWindowLimit(mode) {
  return mode === "shower" ? METEOR_CAP_SHOWER : METEOR_CAP_NORMAL;
}

function armNextMeteor(mode) {
  if (document.hidden || isReducedMotion()) return;
  const now = Date.now();
  const cap = meteorWindowLimit(mode);
  const count = pruneMeteorHistory(now);
  let kind = "normal";
  let delay;

  if (meteorFirstShot) {
    kind = "first";
    delay = 2000 + Math.random() * 900;
    meteorFirstDelayMs = Math.round(delay);
  } else if (mode === "shower") {
    kind = "shower";
    delay = 2700 + Math.random() * 700;
  } else if (meteorPendingBurst > 0) {
    kind = "burst";
    delay = 1500 + Math.random() * 1500;
  } else if (meteorQuietNext) {
    kind = "quiet";
    delay = 10000 + Math.random() * 6000;
  } else {
    delay = 3000 + Math.random() * 7000;
  }

  if (count >= cap) {
    const oldest = meteorHistory.length ? Math.min(...meteorHistory) : now;
    const wait = Math.max(700, oldest + METEOR_WINDOW_MS - now + 350 + Math.random() * 900);
    delay = Math.max(delay, wait);
    if (!meteorFirstShot) {
      meteorPendingBurst = 0;
      meteorQuietNext = false;
    }
  }

  meteorLastDelayMs = Math.round(delay);
  meteorScheduledMode = mode;
  if (meteorTimer !== null) clearTimeout(meteorTimer);
  meteorTimer = setTimeout(() => {
    meteorTimer = null;
    const ctx = getMeteorContext();
    if (!ctx.allowed) {
      meteorSchedulerKey = "";
      return;
    }
    if (pruneMeteorHistory() >= meteorWindowLimit(ctx.mode)) {
      armNextMeteor(ctx.mode);
      return;
    }
    const wasFirst = meteorFirstShot;
    if (kind === "first") meteorFirstShot = false;
    if (kind === "quiet") meteorQuietNext = false;
    const record = fireMeteor({ auto: true });
    if (record && ctx.mode === "normal") {
      if (meteorPendingBurst > 0) {
        meteorPendingBurst -= 1;
        if (meteorPendingBurst === 0) meteorQuietNext = true;
      } else if (!wasFirst && Math.random() < 0.2) {
        meteorPendingBurst = Math.random() < 0.52 ? 1 : 2;
      }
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
  if (forceRestart || key !== meteorSchedulerKey) {
    meteorPendingBurst = 0;
    meteorQuietNext = false;
    meteorFirstShot = true;
    meteorFirstDelayMs = null;
    meteorLastDelayMs = null;
    recentSlots = [];
  }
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
  if (recentSlots.length > 3) recentSlots.shift();

  const outsideContent =
    point.x < metrics.left - 2 || point.x > metrics.right + 2 || point.y < 14;
  const at = Date.now();
  meteorHistory.push(at);
  pruneMeteorHistory(at);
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
    auto: Boolean(options.auto),
    theme: runtime.theme,
    phase: runtime.phase,
    outsideContent,
    mode: ctx.mode,
    windowCount: meteorHistory.length,
    at
  };
  recentMeteors.push(record);
  if (recentMeteors.length > 160) recentMeteors.shift();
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
  if (!galaxyBake) ensureGalaxyCanvas();
  refresh();
}

function getState() {
  if (!runtime) return null;
  const ctx = getMeteorContext();
  const windowCount = pruneMeteorHistory();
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
    mode: runtime.mode,
    forced: runtime.forced,
    eclipse: runtime.eclipse,
    shower: runtime.shower,
    footerNote: runtime.footerNote,
    paletteIndex: runtime.paletteIndex,
    paletteName: runtime.paletteName,
    washKey: runtime.washKey,
    lunar: runtime.lunar,
    moon: runtime.moon,
    galaxy: runtime.galaxy,
    galaxyBake: galaxyBake ? { ...galaxyBake } : null,
    timers: {
      refresh: refreshTimer !== null,
      meteor: meteorTimer !== null,
      meteorExtra: meteorExtraTimer !== null
    },
    meteorAllowed: ctx.allowed,
    meteorMode: ctx.mode,
    meteorInterval: ctx.mode === "shower" ? [2700, 3400] : [3000, 10000],
    meteorFirstDelayMs,
    meteorLastDelayMs,
    meteorScheduledMode,
    meteorWindowSeconds: METEOR_WINDOW_MS / 1000,
    meteorWindowLimit: meteorWindowLimit(ctx.mode),
    meteorWindowCount60: windowCount,
    meteorHistory: meteorHistory.slice(),
    recentMeteors: recentMeteors.slice(-60),
    meteorPendingBurst,
    meteorQuietNext,
    meteorFirstShot,
    meteorEnteredAt: runtime.nowIso,
    recentSlots: recentSlots.slice(),
    mouseMeteorCount,
    mouseCooldownRemainingMs: Math.max(0, Math.round(mouseMeteorReadyAt - performance.now())),
    reducedMotion: isReducedMotion(),
    hidden: Boolean(document.hidden)
  };
}

function warmGalaxyNoise() {
  /* 首次导入时把噪声函数预热到 JIT 稳态，避免首帧烘焙吃解释器冷启动 */
  let acc = 0;
  for (let i = 0; i < 2400; i += 1) {
    const u = (i % 61) / 61;
    const v = ((i * 7) % 53) / 53;
    acc += fbm2D(u * 3.1, v * 3.3, 3, 17 + (i & 3)) + fbm2D(u * 6.7, v * 6.1, 2, 83 + (i & 1));
  }
  const wn = 28;
  const wh = 28;
  const wdata = new Uint8ClampedArray(wn * wh * 4);
  const wEdge = new Float32Array(wn).fill(1);
  const wCy = new Float32Array(wn).fill(0.5);
  const wSigma = new Float32Array(wn).fill(0.1);
  const wCore = new Float32Array(wn).fill(0.5);
  const wRift1 = new Float32Array(wn).fill(0.5);
  const wRift2 = new Float32Array(wn).fill(0.53);
  for (let r = 0; r < 3; r += 1) {
    paintGalaxyNebula(wdata, wn, wh, wEdge, wCy, wSigma, wCore, wRift1, wRift2);
  }
  return acc + wdata[0];
}

function scheduleGalaxyBake() {
  const run = () => ensureGalaxyCanvas();
  const arm = () => {
    const idle = () => {
      if ("requestIdleCallback" in window) {
        window.requestIdleCallback(run, { timeout: 600 });
      } else {
        setTimeout(run, 60);
      }
    };
    setTimeout(idle, 260);
  };
  if (document.readyState === "complete") arm();
  else window.addEventListener("load", arm, { once: true });
}

function warmCanvas2D() {
  /* 把浏览器首次创建 2D 画布上下文的 Skia 初始化移出计时区间 */
  const probe = document.createElement("canvas");
  probe.width = 16;
  probe.height = 16;
  const g = probe.getContext("2d", { alpha: true });
  if (!g) return;
  const im = g.createImageData(16, 16);
  g.putImageData(im, 0, 0);
  const src = document.createElement("canvas");
  src.width = 8;
  src.height = 8;
  g.imageSmoothingEnabled = true;
  g.drawImage(src, 0, 0, 16, 16);
}

let noiseWarmDone = false;
if (!noiseWarmDone) {
  noiseWarmDone = true;
  warmGalaxyNoise();
  warmCanvas2D();
}

export function initSky() {
  skyLayer = document.getElementById("sky-layer");
  if (!skyLayer) return;
  washLayers = Array.from(skyLayer.querySelectorAll(".sky-wash"));
  footerNote = document.getElementById("sky-footer-note");
  moonEl = document.getElementById("sky-moon");
  moonLitPathEl = document.getElementById("sky-moon-lit-path");
  meteorEls = Array.from(skyLayer.querySelectorAll(".sky-meteor"));
  forcedSky = readSkyParam();

  skyLayer.style.setProperty("--sky-stars-dark-image", buildStarSvg({ seed: 20261217 }));
  ensureGalaxyCanvas();

  meteorEls.forEach((el) => {
    el.addEventListener("animationend", () => el.classList.remove("is-flying"));
  });

  let resizeTimer = null;
  window.addEventListener("resize", () => {
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeTimer = null;
      if (!document.hidden) {
        refresh(true);
        ensureGalaxyCanvas();
      }
    }, 160);
  }, { passive: true });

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
  /* 首帧与页面加载完成后再烘焙，避开脚本启动高峰，仍只算一次 */
  scheduleGalaxyBake();
  armRefreshTimer();

  window.__sky = {
    refresh: (instant = false) => refresh(Boolean(instant)),
    getState,
    fireMeteor: (options) => fireMeteor(options || {}),
    getPaletteForDate,
    getRecentMeteors: () => recentMeteors.slice(),
    getMeteorHistory: () => meteorHistory.slice(),
    getMetrics,
    getGalaxyBakeInfo: () => (galaxyBake ? { ...galaxyBake } : null),
    getSlots: () => SLOT_IDS.slice(),
    computeLunar: (date) => computeLunar(date || new Date(), runtime ? runtime.lat : 31.23, runtime ? runtime.lon : 121.47),
    computeGalaxy: (date) => computeGalaxy(date || new Date(), runtime ? runtime.lat : 31.23, runtime ? runtime.lon : 121.47, getMetrics()),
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