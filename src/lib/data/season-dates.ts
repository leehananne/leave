/**
 * Dates a season runs on, where weather averages can't say: autumn colour, ski lifts and snow, trail openings and
 * crowded weeks (D-026). Hand-kept, each with where it comes from. An airport without an entry has no data, and the
 * form asks for months. season.ts turns these into scores.
 */

/** "11-28": month and day, any year. */
export type MonthDay = string;
export type Range = [from: MonthDay, to: MonthDay];

/**
 * When the leaves peak around each airport. One date is an average; two are the averages of two cities it serves.
 * - Japan: the Meteorological Agency's maple dates, averaged over 2016–2025 because the 1991–2020 normals now run
 *   early. https://www.data.jma.go.jp/sakura/data/pdf/015.pdf
 * - Korea: the Meteorological Administration's 1991–2020 normals for the nearest mountain, as quoted in the news
 *   (its own page shows only this year). https://www.segye.com/newsView/20261016511446 No average found for Busan.
 * - Beijing: Fragrant Hills. https://news.bjd.com.cn/2024/10/18/10938712.shtml
 * - Queenstown: Arrowtown. https://www.queenstownnz.co.nz/stories/post/the-best-places-to-see-autumn-colours/
 */
const FOLIAGE_DATES: [airports: string, from: MonthDay, to?: MonthDay][] = [
  ["CTS OKD", "11-07"],
  ["HKD", "11-08"],
  ["HNA", "11-19"],
  ["SDJ", "11-23"],
  ["HIJ", "11-24"],
  ["KMQ", "11-27"],
  ["HND NRT", "11-28"],
  ["TAK", "11-29"],
  ["NGO", "12-01"],
  ["KIX ITM UKB", "12-01", "12-10"], // Osaka, Kyoto
  ["FUK", "12-04"],
  ["KOJ", "12-08"],
  ["YNY", "10-17"], // Seoraksan
  ["ICN GMP", "10-28"], // Bukhansan
  ["CJU", "10-28"], // Hallasan
  ["TAE", "10-28"], // Palgongsan
  ["KWJ", "11-04"], // Mudeungsan
  ["PEK PKX", "10-31"],
  ["ZQN", "04-25"],
];

export interface Ski {
  lifts: Range;
  /** Average snow depth in cm, Jan–Dec. */
  depth?: number[];
  /** Without depths: when most runs are open. Snow builds up to it from opening day, and thins out after it. */
  full?: Range;
}

/**
 * The ski area most people use each airport for.
 * - Niseko, for Sapporo. https://japanskiexperience.com/blog/niseko-united-opening-dates/
 * - Yuzawa, for Tokyo. Lifts: https://japowguides.com/news/gala-open-2627-en
 * - Hakuba, for Nagoya. Lifts: https://www.hakuba-global.com/en/hakuba-winter-calendar/
 *   Yuzawa and Hakuba depths: Meteorological Agency monthly averages for the two towns.
 * - Pyeongchang, for Seoul. https://seoulsunbae.com/korea-ski-season-calendar/
 * - Queenstown's fields and Mt Hutt. https://www.omegarentalcars.com/blog/new-zealand-ski-season-dates/
 *   When most runs are open is our estimate.
 * - The Snowy Mountains: Spencers Creek depths, 1954 on. https://www.vdrsyd.com/mp/snow.html
 * - Mt Buller and Falls Creek, for Melbourne.
 *   https://blog.maisonsport.com/blog/southern-hemisphere-ski-season-opening-and-closing-dates/
 *   When most runs are open is our estimate.
 */
const SKI_AREAS: [airports: string, ski: Ski][] = [
  ["CTS OKD", { lifts: ["11-28", "05-05"], depth: [155, 181, 170, 101, 0, 0, 0, 0, 0, 1, 36, 99] }],
  ["HND NRT KIJ", { lifts: ["12-19", "05-05"], depth: [173, 202, 159, 52, 0, 0, 0, 0, 0, 0, 6, 92] }],
  ["NGO", { lifts: ["12-01", "05-05"], depth: [82, 97, 70, 7, 0, 0, 0, 0, 0, 0, 7, 46] }],
  ["ICN GMP YNY", { lifts: ["11-22", "03-22"], full: ["12-15", "02-28"] }],
  ["ZQN", { lifts: ["06-13", "10-11"], full: ["07-04", "09-13"] }],
  ["CHC", { lifts: ["06-12", "10-11"], full: ["07-04", "09-13"] }],
  ["SYD CBR", { lifts: ["06-06", "10-05"], depth: [0, 0, 0, 0, 0, 35, 105, 150, 158, 90, 0, 0] }],
  ["MEL AVV", { lifts: ["06-06", "10-04"], full: ["07-04", "09-13"] }],
];

export interface Trails {
  /** "Great Walks season", as it reads after "2 weeks before". */
  season: string;
  /** "Hiking {where} is best …" */
  where: string;
  /** `score` is under 1 for the lesser of two seasons. */
  open: { range: Range; score?: number }[];
}

/**
 * Where people go for mountain trails that open and close. Everywhere else, hiking is scored on the weather, like a
 * city trip.
 * - Japan Alps. https://www.japan.travel/en/sports/hiking/courses/mt-yarigatake/ ("July to September")
 * - Nepal: autumn has the clearest skies, spring is the second season. https://ntb.gov.np/en/national-parks-of-nepal
 *   How much spring counts is our estimate.
 * - New Zealand: the Great Walks season, by the Milford Track's dates.
 *   https://www.doc.govt.nz/parks-and-recreation/places-to-go/fiordland/places/fiordland-national-park/things-to-do/tracks/milford-track/
 */
const TRAIL_SEASONS: [airports: string, trails: Trails][] = [
  ["HND NRT NGO", { season: "Alps hiking season", where: "in the Japan Alps", open: [{ range: ["07-01", "09-30"] }] }],
  ["KTM", { season: "trekking season", where: "in Nepal", open: [{ range: ["10-01", "11-30"] }, { range: ["03-01", "05-31"], score: 0.8 }] }],
  ["AKL ZQN CHC", { season: "Great Walks season", where: "on the Great Walks", open: [{ range: ["11-01", "04-30"] }] }],
];

const byAirport = <T>(rows: [string, T][]): Record<string, T> =>
  Object.fromEntries(rows.flatMap(([airports, v]) => airports.split(" ").map((a) => [a, v])));

export const FOLIAGE: Record<string, Range> = byAirport(FOLIAGE_DATES.map(([a, from, to]) => [a, [from, to ?? from]]));
export const SKI: Record<string, Ski> = byAirport(SKI_AREAS);
export const TRAILS: Record<string, Trails> = byAirport(TRAIL_SEASONS);

/** A week when the whole country travels. Dates without a year come round every year; the rest are lunar, one entry a year. */
export interface CrowdWeek {
  name: string;
  from: string;
  to: string;
}

/**
 * Only ever a note on a window: crowds don't lower its score.
 * - Japan. https://www.nippon.com/en/articles/-/19287, https://selfguidejapan.com/blog/japan-golden-week-2027
 * - China 2027. https://www.gov.cn/zhengce/content/202611/content_7085101.htm
 * - Hong Kong 2027. https://www.gov.hk/en/about/abouthk/holiday/2027.htm
 * - Korea 2027. https://koreasum.com/holidays/2027/
 * - Taiwan 2027. https://silkpath.org/taiwan-public-holidays-2027/
 * - Vietnam 2027. https://daytripsvietnam.com/guides/vietnam-public-holidays-2027/
 */
export const CROWDS: Record<string, CrowdWeek[]> = {
  JP: [
    { name: "New Year", from: "12-29", to: "01-03" },
    { name: "Golden Week", from: "04-29", to: "05-05" },
    { name: "Obon", from: "08-13", to: "08-16" },
  ],
  CN: [
    { name: "Lunar New Year", from: "2027-02-05", to: "2027-02-13" },
    { name: "Labour Day week", from: "05-01", to: "05-05" },
    { name: "National Day week", from: "10-01", to: "10-07" },
  ],
  HK: [{ name: "Lunar New Year", from: "2027-02-06", to: "2027-02-09" }],
  KR: [
    { name: "Lunar New Year", from: "2027-02-06", to: "2027-02-09" },
    { name: "Chuseok", from: "2027-09-14", to: "2027-09-16" },
  ],
  TW: [{ name: "Lunar New Year", from: "2027-02-04", to: "2027-02-10" }],
  TH: [{ name: "Songkran", from: "04-13", to: "04-15" }],
  VN: [{ name: "Tết", from: "2027-02-04", to: "2027-02-10" }],
};
