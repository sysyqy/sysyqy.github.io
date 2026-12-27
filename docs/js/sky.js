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

/* 浅色太阳角度天色梯度：明度干净通透，告别灰浊感，同时与卡片顶缘微呼应 */
const DAY_GRADIENT =
  "radial-gradient(88% 52% at 14% 0%, rgba(164,208,246,0.40) 0%, transparent 64%), " +
  "radial-gradient(76% 50% at 88% 100%, rgba(252,222,186,0.42) 0%, transparent 68%), " +
  "linear-gradient(180deg, #e7f0f8 0%, #f4f2ec 50%, #f5efe6 100%)";

const MORNING_GRADIENT =
  "radial-gradient(84% 52% at 12% 0%, rgba(176,222,236,0.42) 0%, transparent 64%), " +
  "radial-gradient(72% 46% at 90% 8%, rgba(254,230,204,0.42) 0%, transparent 64%), " +
  "linear-gradient(180deg, #e8f3f4 0%, #f5f1ea 52%, #f4ede3 100%)";

const AFTERNOON_GRADIENT =
  "radial-gradient(82% 52% at 88% 0%, rgba(252,214,168,0.46) 0%, transparent 64%), " +
  "radial-gradient(76% 48% at 14% 100%, rgba(190,214,238,0.34) 0%, transparent 66%), " +
  "linear-gradient(180deg, #f3ede2 0%, #f5efe6 52%, #efeae2 100%)";

/* 浅色入夜：清澈浅月靛，干净微凉不发脏 */
const LIGHT_NIGHT_GRADIENT =
  "radial-gradient(76% 48% at 82% 4%, rgba(186,210,242,0.44) 0%, transparent 66%), " +
  "radial-gradient(82% 52% at 14% 96%, rgba(212,208,236,0.28) 0%, transparent 70%), " +
  "linear-gradient(180deg, #e4eaf3 0%, #eceef4 50%, #f2f1f0 100%)";

/* 深色白昼：沉稳炭黑底，地平线略带克制的冷蓝或暖金微光 */
const DARK_DAY_GRADIENT =
  "radial-gradient(88% 54% at 50% 108%, rgba(84,76,66,0.20) 0%, transparent 64%), " +
  "radial-gradient(70% 48% at 10% 0%, rgba(44,68,98,0.24) 0%, transparent 70%), " +
  "linear-gradient(180deg, #10141c 0%, #141312 54%, #171614 100%)";

const DARK_DAWN_GRADIENT =
  "radial-gradient(84% 48% at 16% 0%, rgba(128,84,64,0.24) 0%, transparent 64%), " +
  "radial-gradient(72% 48% at 88% 100%, rgba(48,64,96,0.24) 0%, transparent 68%), " +
  "linear-gradient(180deg, #171316 0%, #141314 54%, #101218 100%)";

const DARK_DUSK_GRADIENT =
  "radial-gradient(84% 48% at 86% 0%, rgba(124,72,62,0.24) 0%, transparent 64%), " +
  "radial-gradient(72% 48% at 14% 100%, rgba(56,50,86,0.24) 0%, transparent 68%), " +
  "linear-gradient(180deg, #161217 0%, #131214 54%, #0f1118 100%)";

/* 深色星夜：更纯粹的午夜蓝黑底色，衬托真实双分布星图与银河暗尘带 */
const DARK_DEEP_GRADIENT =
  "radial-gradient(92% 54% at 50% 110%, rgba(62,56,54,0.16) 0%, transparent 64%), " +
  "radial-gradient(72% 48% at 12% 0%, rgba(28,46,76,0.28) 0%, transparent 70%), " +
  "linear-gradient(180deg, #090c12 0%, #0e1015 52%, #131315 100%)";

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


const SOLAR_TYPE_LABEL = { T: "日全食", A: "日环食", P: "日偏食", H: "混合食" };
const SOLAR_PRIORITY = { P: 1, H: 2, A: 3, T: 4 };

const SHOWERS = {
  quadrantids: { label: "象限仪座流星雨" },
  perseids: { label: "英仙座流星雨" },
  geminids: { label: "双子座流星雨" }
};

const SKY_PREVIEWS = new Set([
  "dawn", "noon", "dusk", "night", "geminids", "solar-eclipse",
  "light-night", "milkyway"
]);

const SLOT_IDS = [
  "top-left", "top-mid", "top-right",
  "upper-left", "upper-mid", "upper-right",
  "mid-left", "mid-right"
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

/* 真实天文双分布星图：约 460 颗星点，55% 沿斜向银道带高斯聚集，45% 均匀分布；
   按恒星光谱色温配色（O/B 蓝白、A 纯白、F/G 暖白、K/M 浅橙金），14 颗亮星配柔和光晕与纤细星芒 */
function buildStarSvg({ seed, width = 1440, height = 900 }) {
  const rand = mulberry32(seed);
  const gauss = () => ((rand() + rand() + rand()) / 3 - 0.5) * 2;
  const pickColor = () => {
    const roll = rand();
    if (roll < 0.24) return "#bdd8ff";
    if (roll < 0.62) return "#ffffff";
    if (roll < 0.86) return "#fff4df";
    return "#ffd2a0";
  };
  const parts = [];
  const galaxyPoint = () => {
    const t = rand();
    const cx = width * (-0.08 + t * 1.16);
    const cy = height * (0.86 - t * 0.72);
    const spread = gauss() * height * 0.26;
    return {
      x: cx + spread * 0.55,
      y: cy + spread * 0.82
    };
  };
  const addStar = (x, y, minR, maxR, minO, maxO) => {
    if (x < -4 || x > width + 4 || y < -4 || y > height + 4) return;
    const r = (minR + rand() * (maxR - minR)).toFixed(2);
    const o = (minO + rand() * (maxO - minO)).toFixed(2);
    parts.push(`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r}" fill="${pickColor()}" fill-opacity="${o}"/>`);
  };
  // 银道带密集微尘星
  for (let i = 0; i < 252; i += 1) {
    const pt = galaxyPoint();
    const tier = rand();
    if (tier < 0.72) addStar(pt.x, pt.y, 0.35, 0.65, 0.22, 0.52);
    else if (tier < 0.94) addStar(pt.x, pt.y, 0.7, 1.05, 0.48, 0.78);
    else addStar(pt.x, pt.y, 1.1, 1.48, 0.72, 0.94);
  }
  // 全天球随机恒星
  for (let i = 0; i < 196; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const tier = rand();
    if (tier < 0.68) addStar(x, y, 0.4, 0.72, 0.26, 0.55);
    else if (tier < 0.93) addStar(x, y, 0.78, 1.15, 0.52, 0.82);
    else addStar(x, y, 1.2, 1.56, 0.76, 0.96);
  }
  // 14 颗一等亮星：柔晕 + 细十字星芒
  for (let i = 0; i < 14; i += 1) {
    const useGal = i < 6;
    const pt = useGal ? galaxyPoint() : { x: width * (0.04 + rand() * 0.92), y: height * (0.05 + rand() * 0.90) };
    const x = clamp(pt.x, 12, width - 12);
    const y = clamp(pt.y, 12, height - 12);
    const color = pickColor();
    const spike = (3.4 + rand() * 2.8).toFixed(1);
    const fx = x.toFixed(1);
    const fy = y.toFixed(1);
    parts.push(`<circle cx="${fx}" cy="${fy}" r="${(3.2 + rand() * 2.0).toFixed(1)}" fill="${color}" fill-opacity="0.16"/>`);
    parts.push(`<path d="M${(x - Number(spike)).toFixed(1)} ${fy} H${(x + Number(spike)).toFixed(1)} M${fx} ${(y - Number(spike)).toFixed(1)} V${(y + Number(spike)).toFixed(1)}" stroke="${color}" stroke-opacity="0.34" stroke-width="0.6" stroke-linecap="round"/>`);
    parts.push(`<circle cx="${fx}" cy="${fy}" r="${(1.3 + rand() * 0.48).toFixed(2)}" fill="${color}" fill-opacity="0.96"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice">${parts.join("")}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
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


let cachedMetrics = null;
let themeMeteorTimer = 0;

function getMetrics(skipReflow = false) {
  if (skipReflow && cachedMetrics) return cachedMetrics;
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
  cachedMetrics = { width, height, left, right, topbarBottom };
  return cachedMetrics;
}

function pickSlotIndex(metrics, random) {
  const candidates = [];
  for (let i = 0; i < SLOT_IDS.length; i += 1) {
    if (!recentSlots.includes(i)) candidates.push(i);
  }
  const pool = candidates.length ? candidates : SLOT_IDS.map((_, i) => i);
  return pool[Math.floor(random() * pool.length)];
}

function pointForSlot(slotIndex, metrics, random) {
  const w = Math.max(320, metrics.width || 1440);
  const h = Math.max(480, metrics.height || 900);
  const bandX = [
    [0.06, 0.34],
    [0.35, 0.65],
    [0.66, 0.94],
    [0.08, 0.36],
    [0.36, 0.66],
    [0.64, 0.93],
    [0.07, 0.38],
    [0.62, 0.93]
  ];
  const bandY = [
    [0.02, 0.18],
    [0.02, 0.16],
    [0.02, 0.18],
    [0.18, 0.42],
    [0.16, 0.38],
    [0.18, 0.42],
    [0.38, 0.58],
    [0.38, 0.58]
  ];
  const rx = bandX[slotIndex] || [0.1, 0.9];
  const ry = bandY[slotIndex] || [0.04, 0.46];
  return {
    x: w * (rx[0] + random() * (rx[1] - rx[0])),
    y: h * (ry[0] + random() * (ry[1] - ry[0]))
  };
}

function angleForSlot(slotIndex, showerMode, subtle, random = Math.random) {
  if (showerMode) return 144 + (random() * 2 - 1) * 10;
  const goLeftDown = random() < 0.5;
  const base = goLeftDown ? 142 : 34;
  return base + (random() * 2 - 1) * (subtle ? 8 : 14);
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
let meteorHistory = [];
let meteorPendingBurst = 0;
let meteorQuietNext = false;
let meteorFirstShot = true;
let meteorFirstDelayMs = null;
let meteorLastDelayMs = null;
let meteorScheduledMode = "";
const METEOR_WINDOW_MS = 60000;
const METEOR_CAP_NORMAL = 16;
const METEOR_CAP_SHOWER = 28;
const METEOR_CAP_DAY_DARK = 8;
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
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        next.style.transition = "";
        if (prev && prev !== next) prev.style.transition = "";
      });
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
  const showerDate = getShowerForDate(dateKey);
  let eclipse = "";
  let shower = "";
  let label = "";
  if (forced === "solar-eclipse") {
    eclipse = "solar";
    label = "今日 · 日全食";
  } else if (forced === "geminids") {
    shower = "geminids";
    label = "今夜 · 双子座流星雨";
  } else if (!forced) {
    if (solarEvent) {
      eclipse = "solar";
      label = `今日 · ${solarEvent.label}`;
    } else if (showerDate) {
      shower = showerDate;
      label = `今夜 · ${SHOWERS[showerDate].label}`;
    }
  }
  return { eclipse, shower, label, solarEvent, showerDate };
}

function computeState(now, instant = false, options = {}) {
  const theme = themeNow();
  const tz = resolveTimezone(now);
  const solar = computeSolar(now, tz.lat, tz.lon, tz.offsetHours);
  const metrics = getMetrics(Boolean(options.skipMetricsReflow));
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
  let cardTint = "rgba(255, 255, 255, 0)";
  let cardBorderTint = theme === "dark" ? "rgba(244, 240, 232, 0.11)" : "rgba(38, 33, 26, 0.085)";

  if (theme === "dark") {
    if (isNight) {
      gradient = DARK_DEEP_GRADIENT;
      washKey = "dark-deep";
      cardTint = "rgba(116, 152, 206, 0.055)";
      cardBorderTint = "rgba(136, 168, 212, 0.13)";
    } else if (phase === "dawn") {
      gradient = DARK_DAWN_GRADIENT;
      washKey = "dark-dawn";
      cardTint = "rgba(222, 152, 118, 0.065)";
      cardBorderTint = "rgba(218, 164, 134, 0.15)";
    } else if (phase === "dusk") {
      gradient = DARK_DUSK_GRADIENT;
      washKey = "dark-dusk";
      cardTint = "rgba(208, 128, 112, 0.065)";
      cardBorderTint = "rgba(208, 146, 136, 0.15)";
    } else {
      gradient = DARK_DAY_GRADIENT;
      washKey = "dark-day";
      cardTint = "rgba(156, 180, 214, 0.045)";
    }
  } else if (isNight) {
    gradient = LIGHT_NIGHT_GRADIENT;
    washKey = "light-night";
    cardTint = "rgba(196, 214, 238, 0.14)";
    cardBorderTint = "rgba(49, 95, 140, 0.12)";
  } else if (phase === "dawn") {
    gradient = palette.dawnCss;
    washKey = `light-dawn-${dateKey}-${palette.index}`;
    cardTint = "rgba(244, 206, 186, 0.20)";
    cardBorderTint = "rgba(182, 118, 92, 0.14)";
  } else if (phase === "dusk") {
    gradient = palette.duskCss;
    washKey = `light-dusk-${dateKey}-${palette.index}`;
    cardTint = "rgba(242, 194, 168, 0.22)";
    cardBorderTint = "rgba(176, 108, 86, 0.15)";
  } else if (subphase === "morning") {
    gradient = MORNING_GRADIENT;
    washKey = `light-morning-${dateKey}-${palette.index}`;
    cardTint = "rgba(204, 230, 238, 0.16)";
    cardBorderTint = "rgba(46, 109, 148, 0.11)";
  } else if (subphase === "afternoon") {
    gradient = AFTERNOON_GRADIENT;
    washKey = `light-afternoon-${dateKey}-${palette.index}`;
    cardTint = "rgba(248, 224, 190, 0.18)";
    cardBorderTint = "rgba(164, 124, 78, 0.12)";
  } else {
    gradient = DAY_GRADIENT;
    washKey = `light-day-${dateKey}-${palette.index}`;
    cardTint = "rgba(200, 224, 246, 0.15)";
    cardBorderTint = "rgba(46, 109, 164, 0.11)";
  }

  root.style.setProperty("--sky-card-tint", cardTint);
  root.style.setProperty("--sky-card-border-tint", cardBorderTint);

  const galaxy = computeGalaxy(now, tz.lat, tz.lon, metrics);
  let galaxyOp = 0;
  if (theme === "dark") {
    if (isNight) {
      if (forced === "milkyway") galaxyOp = 0.58;
      else galaxyOp = clamp(0.36 + clamp((galaxy.maxAltitude + 10) / 80, 0, 1) * 0.16, 0.34, 0.52);
    } else if (forced !== "solar-eclipse") {
      galaxyOp = 0.18;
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
  let mode = runtime.shower ? "shower" : "normal";
  if (forced === "geminids") {
    allowed = dark;
    mode = "shower";
  } else if (forced === "night" || forced === "milkyway") {
    allowed = dark;
  } else if (forced === "light-night" || forced === "dawn" || forced === "noon" || forced === "dusk" || forced === "solar-eclipse") {
    allowed = false;
  } else {
    allowed = dark;
    if (!runtime.isNight) mode = "day-dark";
  }
  allowed = allowed && !isReducedMotion() && !document.hidden;
  return { allowed, mode };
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
  if (mode === "shower") return METEOR_CAP_SHOWER;
  if (mode === "day-dark") return METEOR_CAP_DAY_DARK;
  return METEOR_CAP_NORMAL;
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
    delay = 800 + Math.random() * 700;
    meteorFirstDelayMs = Math.round(delay);
  } else if (mode === "shower") {
    kind = "shower";
    delay = 900 + Math.random() * 1000;
  } else if (mode === "day-dark") {
    kind = "day-dark";
    delay = 3600 + Math.random() * 3200;
  } else if (meteorPendingBurst > 0) {
    kind = "burst";
    delay = 950 + Math.random() * 1150;
  } else if (meteorQuietNext) {
    kind = "quiet";
    delay = 4200 + Math.random() * 2800;
  } else {
    delay = 1800 + Math.random() * 2400;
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

  const angle = angleForSlot(slotIndex, shower, subtle, random);
  const len = subtle ? 85 + random() * 35 : shower ? 140 + random() * 70 : 95 + random() * 105;
  const dist = subtle ? 115 + random() * 55 : shower ? 210 + random() * 130 : 160 + random() * 170;
  const duration = subtle ? 0.72 + random() * 0.24 : shower ? 0.85 + random() * 0.35 : 0.68 + random() * 0.56;
  const opacity = subtle
    ? (runtime.theme === "dark" ? 0.52 : 0.38)
    : (runtime.theme === "dark" ? (0.48 + random() * 0.38) : 0.56);
  const thickness = subtle ? 1.1 : (1.1 + random() * 0.9);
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
    el.style.setProperty("--m-thickness", `${thickness.toFixed(2)}px`);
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
  if (recentSlots.length > 4) recentSlots.shift();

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

function refresh(instant = false, options = {}) {
  const now = new Date();
  const snapshot = computeState(now, instant, options);
  runtime = snapshot;
  if (!options.deferMeteors) ensureMeteorScheduler(false);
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
  refresh(true, { skipMetricsReflow: true, deferMeteors: true });
  if (themeMeteorTimer) clearTimeout(themeMeteorTimer);
  themeMeteorTimer = setTimeout(() => {
    themeMeteorTimer = 0;
    ensureMeteorScheduler(false);
  }, 380);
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
    galaxy: runtime.galaxy,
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





function ensureGalaxyImg() {
  if (!skyLayer) return;
  const milkyway = skyLayer.querySelector(".sky-milkyway");
  if (!milkyway) return;
  milkyway.querySelectorAll(".sky-galaxy-canvas, img.sky-galaxy-img").forEach((el) => el.remove());
}

export function initSky() {
  skyLayer = document.getElementById("sky-layer");
  if (!skyLayer) return;
  washLayers = Array.from(skyLayer.querySelectorAll(".sky-wash"));
  footerNote = document.getElementById("sky-footer-note");
  meteorEls = Array.from(skyLayer.querySelectorAll(".sky-meteor"));
  forcedSky = readSkyParam();

  skyLayer.style.setProperty("--sky-stars-dark-image", buildStarSvg({ seed: 20261217 }));
  ensureGalaxyImg();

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
        ensureGalaxyImg();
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
  armRefreshTimer();

  window.__sky = {
    refresh: (instant = false) => refresh(Boolean(instant)),
    getState,
    fireMeteor: (options) => fireMeteor(options || {}),
    getPaletteForDate,
    getRecentMeteors: () => recentMeteors.slice(),
    getMeteorHistory: () => meteorHistory.slice(),
    getMetrics,
    getSlots: () => SLOT_IDS.slice(),
    computeGalaxy: (date) => computeGalaxy(date || new Date(), runtime ? runtime.lat : 31.23, runtime ? runtime.lon : 121.47, getMetrics()),
    getEclipseTables: () => ({
      solar: SOLAR_TABLE.map((item) => ({ ...item })),
      counts: {
        solar: SOLAR_TABLE.length,
        solarLocalDates: SOLAR_LOCAL_MAP.size
      }
    })
  };
}