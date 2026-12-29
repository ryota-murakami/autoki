/**
 * Cities used by the programmatic time-difference pages.
 *
 * Each city carries a distinct meeting context so pair pages do not collapse
 * into one swapped template. Slugs and IANA zones are stable public URLs.
 */

export type City = {
  id: string;
  timeZone: string;
  nameJa: string;
  nameEn: string;
  countryJa: string;
  countryEn: string;
  /** Common Japanese short names people type, such as LA or NY. */
  aliasesJa?: readonly string[];
  /** One sentence on why teams actually book this city. */
  sceneJa: string;
  sceneEn: string;
};

export const CITIES: City[] = [
  {
    id: "tokyo",
    timeZone: "Asia/Tokyo",
    nameJa: "東京",
    nameEn: "Tokyo",
    countryJa: "日本",
    countryEn: "Japan",
    sceneJa: "日本の事業・開発の基準時刻で、サマータイムはありません。",
    sceneEn: "Japan's business and engineering reference time. It does not observe daylight saving.",
  },
  {
    id: "seoul",
    timeZone: "Asia/Seoul",
    nameJa: "ソウル",
    nameEn: "Seoul",
    countryJa: "韓国",
    countryEn: "South Korea",
    sceneJa: "韓国のプロダクト・事業チームとの定例が多く、標準時は日本と同じです。",
    sceneEn: "Common for Korean product and business teams. Standard time matches Japan.",
  },
  {
    id: "shanghai",
    timeZone: "Asia/Shanghai",
    nameJa: "上海",
    nameEn: "Shanghai",
    countryJa: "中国",
    countryEn: "China",
    sceneJa: "中国本土の事業拠点で、標準時は全国 UTC+8、サマータイムはありません。",
    sceneEn: "Mainland China business hub. The whole country stays on UTC+8 with no daylight saving.",
  },
  {
    id: "hong-kong",
    timeZone: "Asia/Hong_Kong",
    nameJa: "香港",
    nameEn: "Hong Kong",
    countryJa: "香港",
    countryEn: "Hong Kong",
    sceneJa: "アジアの金融・地域統括との会議が多く、サマータイムはありません。",
    sceneEn: "Finance and regional HQ calls. Hong Kong does not observe daylight saving.",
  },
  {
    id: "taipei",
    timeZone: "Asia/Taipei",
    nameJa: "台北",
    nameEn: "Taipei",
    countryJa: "台湾",
    countryEn: "Taiwan",
    sceneJa: "台湾の製造・テック拠点で、標準時は通年 UTC+8 です。",
    sceneEn: "Manufacturing and tech teams in Taiwan, on UTC+8 all year.",
  },
  {
    id: "singapore",
    timeZone: "Asia/Singapore",
    nameJa: "シンガポール",
    nameEn: "Singapore",
    countryJa: "シンガポール",
    countryEn: "Singapore",
    sceneJa: "東南アジアの地域統括との会議が多く、サマータイムはありません。",
    sceneEn: "Southeast Asia regional headquarters. No daylight saving.",
  },
  {
    id: "bangkok",
    timeZone: "Asia/Bangkok",
    nameJa: "バンコク",
    nameEn: "Bangkok",
    countryJa: "タイ",
    countryEn: "Thailand",
    sceneJa: "タイの事業・サポート拠点で、標準時は通年 UTC+7 です。",
    sceneEn: "Thailand business and support teams, fixed at UTC+7.",
  },
  {
    id: "jakarta",
    timeZone: "Asia/Jakarta",
    nameJa: "ジャカルタ",
    nameEn: "Jakarta",
    countryJa: "インドネシア",
    countryEn: "Indonesia",
    sceneJa: "インドネシア西部（ジャカルタ）の拠点で、サマータイムはありません。",
    sceneEn: "Western Indonesia (Jakarta). No daylight saving.",
  },
  {
    id: "manila",
    timeZone: "Asia/Manila",
    nameJa: "マニラ",
    nameEn: "Manila",
    countryJa: "フィリピン",
    countryEn: "Philippines",
    sceneJa: "フィリピンのサポート・開発拠点で、標準時は通年 UTC+8 です。",
    sceneEn: "Philippines support and engineering, fixed at UTC+8.",
  },
  {
    id: "ho-chi-minh",
    timeZone: "Asia/Ho_Chi_Minh",
    nameJa: "ホーチミン",
    nameEn: "Ho Chi Minh City",
    countryJa: "ベトナム",
    countryEn: "Vietnam",
    sceneJa: "ベトナムの開発委託先とのスタンドアップが多く、サマータイムはありません。",
    sceneEn: "Vietnam engineering standups. No daylight saving.",
  },
  {
    id: "kuala-lumpur",
    timeZone: "Asia/Kuala_Lumpur",
    nameJa: "クアラルンプール",
    nameEn: "Kuala Lumpur",
    countryJa: "マレーシア",
    countryEn: "Malaysia",
    sceneJa: "マレーシアの地域拠点で、標準時は通年 UTC+8 です。",
    sceneEn: "Malaysia regional office, fixed at UTC+8.",
  },
  {
    id: "bangalore",
    timeZone: "Asia/Kolkata",
    nameJa: "バンガロール",
    nameEn: "Bangalore",
    countryJa: "インド",
    countryEn: "India",
    sceneJa:
      "インドの開発拠点です。コルカタと同じインド標準時（UTC+5:30）なので、時差は30分単位になります。",
    sceneEn:
      "India engineering hub. Same India Standard Time as Kolkata (UTC+5:30), so the gap includes 30 minutes.",
  },
  {
    id: "dubai",
    timeZone: "Asia/Dubai",
    nameJa: "ドバイ",
    nameEn: "Dubai",
    countryJa: "アラブ首長国連邦",
    countryEn: "United Arab Emirates",
    sceneJa: "中東のハブで、標準時は通年 UTC+4、サマータイムはありません。",
    sceneEn: "Middle East hub, fixed at UTC+4 with no daylight saving.",
  },
  {
    id: "sydney",
    timeZone: "Australia/Sydney",
    nameJa: "シドニー",
    nameEn: "Sydney",
    countryJa: "オーストラリア",
    countryEn: "Australia",
    sceneJa: "オーストラリア東部の拠点で、南半球の夏時間により日本の冬に時差が広がります。",
    sceneEn: "Eastern Australia. Southern-hemisphere daylight saving widens the gap during Japan's winter.",
  },
  {
    id: "melbourne",
    timeZone: "Australia/Melbourne",
    nameJa: "メルボルン",
    nameEn: "Melbourne",
    countryJa: "オーストラリア",
    countryEn: "Australia",
    sceneJa: "オーストラリア南東部の事業拠点で、シドニーと同じ東部夏時間を使います。",
    sceneEn: "Southeastern Australia business teams, on the same eastern time as Sydney.",
  },
  {
    id: "auckland",
    timeZone: "Pacific/Auckland",
    nameJa: "オークランド",
    nameEn: "Auckland",
    countryJa: "ニュージーランド",
    countryEn: "New Zealand",
    sceneJa: "ニュージーランドの拠点で、夏は UTC+13、冬は UTC+12 です。",
    sceneEn: "New Zealand teams. UTC+13 in southern summer and UTC+12 in winter.",
  },
  {
    id: "london",
    timeZone: "Europe/London",
    nameJa: "ロンドン",
    nameEn: "London",
    countryJa: "イギリス",
    countryEn: "United Kingdom",
    sceneJa: "欧州の金融・本社機能との会議が多く、3月末から10月末まで英国夏時間です。",
    sceneEn: "European finance and HQ calls. British Summer Time runs from late March to late October.",
  },
  {
    id: "paris",
    timeZone: "Europe/Paris",
    nameJa: "パリ",
    nameEn: "Paris",
    countryJa: "フランス",
    countryEn: "France",
    sceneJa: "欧州大陸の中央ヨーロッパ時間です。ロンドンとは通年で1時間差があります。",
    sceneEn: "Central European Time. Paris stays one hour ahead of London all year.",
  },
  {
    id: "berlin",
    timeZone: "Europe/Berlin",
    nameJa: "ベルリン",
    nameEn: "Berlin",
    countryJa: "ドイツ",
    countryEn: "Germany",
    sceneJa: "ドイツの製造・スタートアップとの会議が多く、パリと同じ中央ヨーロッパ時間です。",
    sceneEn: "German industry and startup calls, on the same Central European Time as Paris.",
  },
  {
    id: "new-york",
    timeZone: "America/New_York",
    nameJa: "ニューヨーク",
    nameEn: "New York",
    countryJa: "アメリカ",
    countryEn: "United States",
    aliasesJa: ["NY"],
    sceneJa: "米国東部の金融・メディア・本社との打ち合わせが多く、3月と11月に夏時間で1時間動きます。",
    sceneEn: "US Eastern finance, media, and HQ calls. Clocks shift one hour in March and November.",
  },
  {
    id: "toronto",
    timeZone: "America/Toronto",
    nameJa: "トロント",
    nameEn: "Toronto",
    countryJa: "カナダ",
    countryEn: "Canada",
    sceneJa: "カナダ東部の拠点で、ニューヨークと同じ東部時間・ほぼ同じ夏時間の切替です。",
    sceneEn: "Eastern Canada, sharing Eastern Time and nearly the same daylight-saving dates as New York.",
  },
  {
    id: "chicago",
    timeZone: "America/Chicago",
    nameJa: "シカゴ",
    nameEn: "Chicago",
    countryJa: "アメリカ",
    countryEn: "United States",
    sceneJa: "米国中部の事業拠点で、ニューヨークより通年1時間遅れます。",
    sceneEn: "US Central business teams, one hour behind New York all year.",
  },
  {
    id: "los-angeles",
    timeZone: "America/Los_Angeles",
    nameJa: "ロサンゼルス",
    nameEn: "Los Angeles",
    countryJa: "アメリカ",
    countryEn: "United States",
    aliasesJa: ["LA", "ロス"],
    sceneJa: "映画・音楽と西海岸営業の拠点です。夏時間は太平洋時間に合わせて動きます。",
    sceneEn: "Film, music, and West Coast sales. Daylight saving follows Pacific Time.",
  },
  {
    id: "san-francisco",
    timeZone: "America/Los_Angeles",
    nameJa: "サンフランシスコ",
    nameEn: "San Francisco",
    countryJa: "アメリカ",
    countryEn: "United States",
    aliasesJa: ["SF"],
    sceneJa:
      "シリコンバレーのプロダクト・エンジニアチームとの定例が多い都市です。時計はロサンゼルスと同じ太平洋時間です。",
    sceneEn:
      "Silicon Valley product and engineering standups. The clock is the same Pacific Time as Los Angeles.",
  },
  {
    id: "vancouver",
    timeZone: "America/Vancouver",
    nameJa: "バンクーバー",
    nameEn: "Vancouver",
    countryJa: "カナダ",
    countryEn: "Canada",
    sceneJa: "カナダ西海岸の拠点で、シアトルと同じ太平洋時間です。",
    sceneEn: "Canadian West Coast, on the same Pacific Time as Seattle.",
  },
  {
    id: "honolulu",
    timeZone: "Pacific/Honolulu",
    nameJa: "ホノルル",
    nameEn: "Honolulu",
    countryJa: "アメリカ",
    countryEn: "United States",
    sceneJa: "ハワイの拠点です。サマータイムはなく、通年 UTC−10 です。",
    sceneEn: "Hawaii. No daylight saving, fixed at UTC−10.",
  },
  {
    id: "sao-paulo",
    timeZone: "America/Sao_Paulo",
    nameJa: "サンパウロ",
    nameEn: "São Paulo",
    countryJa: "ブラジル",
    countryEn: "Brazil",
    sceneJa: "ブラジルの事業拠点です。夏時間は廃止されていて、通年 UTC−3 です。",
    sceneEn: "Brazil business hub. Daylight saving was abolished, so it stays on UTC−3.",
  },
];

const BY_ID = new Map(CITIES.map((city) => [city.id, city]));

/**
 * Look up a catalog city by its stable slug id.
 *
 * Pair definitions call this at module load so a typo fails immediately.
 *
 * @param id - City id such as `tokyo` or `new-york`.
 * @returns The city, or undefined when the id is not in {@link CITIES}.
 * @example
 * ```ts
 * cityById("tokyo")?.timeZone;
 * ```
 */
export function cityById(id: string): City | undefined {
  return BY_ID.get(id);
}

/**
 * Japanese city label, with common short names in parentheses.
 *
 * Pair headings, the current-time block, and the "what time is it" FAQ call
 * this so a query for LA or NY still matches the city name on the page.
 *
 * @param city - Catalog city.
 * @returns `ロサンゼルス（LA・ロス）`, or the bare name when the city has no alias.
 * @example
 * ```ts
 * cityNameJa(cityById("los-angeles")!);
 * ```
 */
export function cityNameJa(city: City): string {
  const aliases = city.aliasesJa;
  // Cities without a widely used Japanese short name stay a single word.
  if (aliases === undefined) return city.nameJa;
  return `${city.nameJa}（${aliases.join("・")}）`;
}

/**
 * Prefer a catalog city's display name when an IANA zone matches exactly one city.
 *
 * Shared zones (Los Angeles and San Francisco) return the first catalog entry.
 * Create-page prefill uses this for the banner; unknown zones fall back to the raw id.
 *
 * @param timeZone - IANA zone from a query param.
 * @param locale - `ja` or `en` display name.
 * @returns City label, or the raw zone when nothing matches.
 * @example
 * ```ts
 * labelForZone("Asia/Tokyo", "ja");
 * ```
 */
/** Korean city names for zones the create form and demo actually show. */
const NAME_KO: Record<string, string> = {
  tokyo: "도쿄",
  seoul: "서울",
  shanghai: "상하이",
  "hong-kong": "홍콩",
  taipei: "타이베이",
  singapore: "싱가포르",
  bangkok: "방콕",
  jakarta: "자카르타",
  manila: "마닐라",
  "ho-chi-minh": "호치민",
  "kuala-lumpur": "쿠알라룸푸르",
  bangalore: "벵갈루루",
  dubai: "두바이",
  sydney: "시드니",
  melbourne: "멜버른",
  auckland: "오클랜드",
  london: "런던",
  paris: "파리",
  berlin: "베를린",
  "new-york": "뉴욕",
  toronto: "토론토",
  chicago: "시카고",
  "los-angeles": "로스앤젤레스",
  "san-francisco": "샌프란시스코",
  vancouver: "밴쿠버",
  honolulu: "호놀룰루",
  "sao-paulo": "상파울루",
};

export function labelForZone(timeZone: string, locale: "ja" | "en" | "ko"): string {
  const city = CITIES.find((item) => item.timeZone === timeZone);
  if (!city) return timeZone;
  if (locale === "ja") return city.nameJa;
  // Korean create copy used the English city, so "Tokyo 기준" never said 도쿄.
  if (locale === "ko") {
    // Every catalog city has a Korean name. English is only a type fallback.
    /* v8 ignore next */
    return NAME_KO[city.id] ?? city.nameEn;
  }
  return city.nameEn;
}
