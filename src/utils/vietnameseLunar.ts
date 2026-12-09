/**
 * Accurate Vietnamese Lunar Calendar (Âm Lịch Việt Nam, UTC+7)
 * Based on standard astronomical Meeus / Ho Ngoc Duc algorithms (100% offline, zero external API).
 */

const PI = Math.PI;

function INT(d: number): number {
  return Math.floor(d);
}

/** Compute Julian Day Number from Gregorian date (dd/mm/yy) */
export function jdFromDate(dd: number, mm: number, yy: number): number {
  const a = INT((14 - mm) / 12);
  const y = yy + 4800 - a;
  const m = mm + 12 * a - 3;
  let jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - INT(y / 100) + INT(y / 400) - 32045;
  if (jd < 2299161) {
    jd = dd + INT((153 * m + 2) / 5) + 365 * y + INT(y / 4) - 32083;
  }
  return jd;
}

/** Compute k-th New Moon after 1900-01-01 (in Julian Day Number, local timezone) */
function getNewMoonDay(k: number, timeZone: number): number {
  const T = k / 1236.85;
  const T2 = T * T;
  const T3 = T2 * T;
  const dr = PI / 180;
  let Jd1 = 2415020.75933 + 29.53058868 * k + 0.0001178 * T2 - 0.000000155 * T3;
  Jd1 += 0.00033 * Math.sin((166.56 + 132.87 * T - 0.009173 * T2) * dr);
  const M = 359.2242 + 29.10535608 * k - 0.0000333 * T2 - 0.00000347 * T3;
  const Mpr = 306.0253 + 385.81691806 * k + 0.0107306 * T2 + 0.00001236 * T3;
  const F = 21.2964 + 390.67050646 * k - 0.0016528 * T2 - 0.00000239 * T3;
  let C1 = (0.1734 - 0.000393 * T) * Math.sin(M * dr) + 0.0021 * Math.sin(2 * dr * M);
  C1 = C1 - 0.4068 * Math.sin(Mpr * dr) + 0.0161 * Math.sin(dr * 2 * Mpr);
  C1 = C1 - 0.0004 * Math.sin(dr * 3 * Mpr);
  C1 = C1 + 0.0104 * Math.sin(dr * 2 * F) - 0.0051 * Math.sin(dr * (M + Mpr));
  C1 = C1 - 0.0074 * Math.sin(dr * (M - Mpr)) + 0.0004 * Math.sin(dr * (2 * F + M));
  C1 = C1 - 0.0004 * Math.sin(dr * (2 * F - M)) - 0.0006 * Math.sin(dr * (2 * F + Mpr));
  C1 = C1 + 0.001 * Math.sin(dr * (2 * F - Mpr)) + 0.0005 * Math.sin(dr * (2 * Mpr + M));
  let deltat: number;
  if (T < -11) {
    deltat = 0.001 + 0.000839 * T + 0.0002261 * T2 - 0.00000845 * T3 - 0.000000081 * T * T3;
  } else {
    deltat = -0.000278 + 0.000265 * T + 0.000262 * T2;
  }
  const JdNew = Jd1 + C1 - deltat;
  return INT(JdNew + 0.5 + timeZone / 24);
}

/** Sun longitude sector (0..11) at midnight local time */
function getSunLongitude(jdn: number, timeZone: number): number {
  const T = (jdn - 2451545.5 - timeZone / 24) / 36525;
  const T2 = T * T;
  const dr = PI / 180;
  const M = 357.5291 + 35999.0503 * T - 0.0001559 * T2 - 0.00000048 * T * T2;
  const L0 = 280.46645 + 36000.76983 * T + 0.0003032 * T2;
  let DL = (1.9146 - 0.004817 * T - 0.000014 * T2) * Math.sin(dr * M);
  DL += (0.019993 - 0.000101 * T) * Math.sin(dr * 2 * M) + 0.00029 * Math.sin(dr * 3 * M);
  let L = (L0 + DL) * dr;
  L = L - PI * 2 * INT(L / (PI * 2));
  return INT((L / PI) * 6);
}

function getLunarMonth11(yy: number, timeZone: number): number {
  const off = jdFromDate(31, 12, yy) - 2415021;
  const k = INT(off / 29.530588853);
  let nm = getNewMoonDay(k, timeZone);
  const sunLong = getSunLongitude(nm, timeZone);
  if (sunLong >= 9) {
    nm = getNewMoonDay(k - 1, timeZone);
  }
  return nm;
}

function getLeapMonthOffset(a11: number, timeZone: number): number {
  const k = INT((a11 - 2415021.076998695) / 29.530588853 + 0.5);
  let last = 0;
  let i = 1;
  let arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  do {
    last = arc;
    i++;
    arc = getSunLongitude(getNewMoonDay(k + i, timeZone), timeZone);
  } while (arc !== last && i < 14);
  return i - 1;
}

const CAN = ['Giáp', 'Ất', 'Bính', 'Đinh', 'Mậu', 'Kỷ', 'Canh', 'Tân', 'Nhâm', 'Quý'];
const CHI = ['Tý', 'Sửu', 'Dần', 'Mão', 'Thìn', 'Tỵ', 'Ngọ', 'Mùi', 'Thân', 'Dậu', 'Tuất', 'Hợi'];
const CHI_HOURS = [
  'Tý (23–1h)',
  'Sửu (1–3h)',
  'Dần (3–5h)',
  'Mão (5–7h)',
  'Thìn (7–9h)',
  'Tỵ (9–11h)',
  'Ngọ (11–13h)',
  'Mùi (13–15h)',
  'Thân (15–17h)',
  'Dậu (17–19h)',
  'Tuất (19–21h)',
  'Hợi (21–23h)',
];

// Auspicious hours (Giờ Hoàng Đạo) index patterns by Day Chi % 6
const HOANG_DAO_BY_CHI: number[][] = [
  [0, 1, 3, 6, 8, 9],   // Tý, Ngọ
  [2, 3, 5, 8, 10, 11], // Sửu, Mùi
  [0, 1, 4, 5, 7, 10],  // Dần, Thân
  [0, 2, 3, 6, 7, 9],   // Mão, Dậu
  [2, 4, 5, 8, 9, 11],  // Thìn, Tuất
  [1, 4, 6, 7, 10, 11], // Tỵ, Hợi
];

export interface LunarDateInfo {
  day: number;
  month: number;
  year: number;
  leap: boolean;
  jd: number;
  canChiYear: string;
  canChiMonth: string;
  canChiDay: string;
  hoangDaoHours: string[];
  festival: string | null;
}

function getFestivalName(dd: number, mm: number, lDay: number, lMonth: number, leap: boolean): string | null {
  if (!leap) {
    if (lMonth === 1 && lDay === 1) return '🧧 Tết Nguyên Đán (Mùng 1 Tết)';
    if (lMonth === 1 && lDay === 2) return '🧧 Mùng 2 Tết Nguyên Đán';
    if (lMonth === 1 && lDay === 3) return '🧧 Mùng 3 Tết Nguyên Đán';
    if (lMonth === 1 && lDay === 15) return '🏮 Rằm Tháng Giêng (Tết Nguyên Tiêu)';
    if (lMonth === 3 && lDay === 3) return '🍡 Tết Hàn Thực';
    if (lMonth === 3 && lDay === 10) return '🇻🇳 Giỗ Tổ Hùng Vương';
    if (lMonth === 4 && lDay === 15) return '🪷 Đại Lễ Phật Đản (Vesak)';
    if (lMonth === 5 && lDay === 5) return '🌾 Tết Đoan Ngọ';
    if (lMonth === 7 && lDay === 15) return '🪷 Lễ Vu Lan Báo Hiếu';
    if (lMonth === 8 && lDay === 15) return '🥮 Tết Trung Thu';
    if (lMonth === 12 && lDay === 23) return '🐟 Tiễn Ông Công Ông Táo';
  }
  if (mm === 1 && dd === 1) return '🎉 Tết Dương Lịch';
  if (mm === 2 && dd === 14) return '💝 Lễ Tình Nhân (Valentine)';
  if (mm === 3 && dd === 8) return '💐 Quốc tế Phụ nữ 8/3';
  if (mm === 4 && dd === 30) return '🇻🇳 Ngày Giải Phóng Miền Nam 30/4';
  if (mm === 5 && dd === 1) return '🛠️ Quốc tế Lao động 1/5';
  if (mm === 6 && dd === 1) return '🎈 Quốc tế Thiếu nhi 1/6';
  if (mm === 9 && dd === 2) return '🇻🇳 Quốc Khánh Việt Nam 2/9';
  if (mm === 10 && dd === 20) return '🌷 Ngày Phụ nữ Việt Nam 20/10';
  if (mm === 11 && dd === 20) return '📚 Ngày Nhà giáo Việt Nam 20/11';
  if (mm === 12 && dd === 25) return '🎄 Lễ Giáng Sinh (Noel)';
  return null;
}

/**
 * Convert Gregorian date (dd, mm, yy) to Vietnamese Lunar Date (UTC+7)
 */
export function solarToLunar(dd: number, mm: number, yy: number, timeZone = 7): LunarDateInfo {
  const dayNumber = jdFromDate(dd, mm, yy);
  const k = INT((dayNumber - 2415021.076998695) / 29.530588853);
  let monthStart = getNewMoonDay(k + 1, timeZone);
  if (monthStart > dayNumber) {
    monthStart = getNewMoonDay(k, timeZone);
  }
  let a11 = getLunarMonth11(yy, timeZone);
  let b11 = a11;
  let lunarYear: number;
  if (a11 >= monthStart) {
    lunarYear = yy;
    a11 = getLunarMonth11(yy - 1, timeZone);
  } else {
    lunarYear = yy + 1;
    b11 = getLunarMonth11(yy + 1, timeZone);
  }
  const lunarDay = dayNumber - monthStart + 1;
  const diff = INT((monthStart - a11) / 29);
  let lunarLeap = false;
  let lunarMonth = diff + 11;
  if (b11 - a11 > 365) {
    const leapMonthDiff = getLeapMonthOffset(a11, timeZone);
    if (diff >= leapMonthDiff) {
      lunarMonth = diff + 10;
      if (diff === leapMonthDiff) {
        lunarLeap = true;
      }
    }
  }
  if (lunarMonth > 12) lunarMonth -= 12;
  if (lunarMonth >= 11 && diff < 4) lunarYear -= 1;

  const canYear = CAN[(lunarYear + 6) % 10];
  const chiYear = CHI[(lunarYear + 8) % 12];
  const canMonth = CAN[(lunarYear * 12 + lunarMonth + 3) % 10];
  const chiMonth = CHI[(lunarMonth + 1) % 12];
  const canDayIdx = (dayNumber + 9) % 10;
  const chiDayIdx = (dayNumber + 1) % 12;

  const hoangDaoHours = HOANG_DAO_BY_CHI[chiDayIdx % 6].map((hIdx) => CHI_HOURS[hIdx]);

  return {
    day: lunarDay,
    month: lunarMonth,
    year: lunarYear,
    leap: lunarLeap,
    jd: dayNumber,
    canChiYear: `${canYear} ${chiYear}`,
    canChiMonth: `${canMonth} ${chiMonth}`,
    canChiDay: `${CAN[canDayIdx]} ${CHI[chiDayIdx]}`,
    hoangDaoHours,
    festival: getFestivalName(dd, mm, lunarDay, lunarMonth, lunarLeap),
  };
}
