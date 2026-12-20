import { teams } from "./cities.ts";

// Natural Earth populated places. Group by region for shorter flights.
// Keep the game roster and saved team indexes independent of atlas order.
const regions: Record<string, string[]> = {
  "North America": ["USA", "CAN", "MEX"],
  "South America": ["COL", "ECU", "PER", "CHL", "ARG", "URY", "BRA"],
  Africa: ["SEN", "GHA", "NGA", "ZAF", "EGY", "MAR"],
  Europe: [
    "PRT",
    "ESP",
    "FRA",
    "ENG",
    "SCT",
    "NLD",
    "BEL",
    "DEU",
    "ITA",
    "GRC",
  ],
  "Europe & Asia": ["TUR"],
  Asia: ["SAU", "QAT", "IND", "KOR", "JPN"],
  Oceania: ["AUS"],
};
const pins: Record<string, [iso: string, lat: number, lon: number]> = {
  HOU: ["USA", 29.822, -95.342],
  BCN: ["ESP", 41.385, 2.181],
  LON: ["ENG", 51.502, -0.119],
  RIO: ["BRA", -22.923, -43.227],
  BUE: ["ARG", -34.601, -58.399],
  MEX: ["MEX", 19.444, -99.133],
  PAR: ["FRA", 48.869, 2.331],
  ROM: ["ITA", 41.898, 12.481],
  MAD: ["ESP", 40.402, -3.685],
  MUN: ["DEU", 48.132, 11.573],
  AMS: ["NLD", 52.352, 4.915],
  LIS: ["PRT", 38.725, -9.147],
  IST: ["TUR", 41.107, 29.008],
  CAI: ["EGY", 30.052, 31.248],
  CPT: ["ZAF", -33.918, 18.433],
  TYO: ["JPN", 35.687, 139.749],
  SEL: ["KOR", 37.568, 126.998],
  MAN: ["ENG", 53.502, -2.25],
  MIL: ["ITA", 45.472, 9.203],
  LIV: ["ENG", 53.418, -2.92],
  NYC: ["USA", 40.752, -73.982],
  SYD: ["AUS", -33.918, 151.183],
  RAK: ["MAR", 31.632, -8.002],
  BER: ["DEU", 52.524, 13.4],
  LAX: ["USA", 33.992, -118.182],
  MIA: ["USA", 25.79, -80.226],
  DAL: ["USA", 32.822, -96.842],
  SEA: ["USA", 47.572, -122.342],
  CHI: ["USA", 41.832, -87.752],
  ATL: ["USA", 33.832, -84.402],
  TOR: ["CAN", 43.702, -79.422],
  VAN: ["CAN", 49.275, -123.124],
  GDL: ["MEX", 20.672, -103.332],
  SAO: ["BRA", -23.557, -46.627],
  SAN: ["BRA", -23.952, -46.335],
  MVD: ["URY", -34.856, -56.173],
  BOG: ["COL", 4.598, -74.085],
  SCL: ["CHL", -33.448, -70.669],
  LIM: ["PER", -12.046, -77.052],
  UIO: ["ECU", -0.213, -78.502],
  SEV: ["ESP", 37.405, -5.98],
  VLC: ["ESP", 39.487, -0.402],
  OPO: ["PRT", 41.152, -8.622],
  NAP: ["ITA", 40.842, 14.243],
  TRN: ["ITA", 45.072, 7.668],
  DOR: ["DEU", 51.53, 7.45],
  MRS: ["FRA", 43.292, 5.373],
  GLA: ["SCT", 55.876, -4.253],
  BRU: ["BEL", 50.835, 4.331],
  ATH: ["GRC", 37.985, 23.731],
  CAS: ["MAR", 33.602, -7.618],
  LOS: ["NGA", 6.445, 3.39],
  DKR: ["SEN", 14.718, -17.475],
  ACC: ["GHA", 5.552, -0.219],
  JNB: ["ZAF", -26.168, 28.028],
  RUH: ["SAU", 24.643, 46.771],
  DOH: ["QAT", 25.287, 51.533],
  BOM: ["IND", 19.019, 72.855],
  CCU: ["IND", 22.497, 88.323],
  OSA: ["JPN", 34.752, 135.458],
};
export const places = teams.map((team) => {
  const [iso, lat, lon] = pins[team.code];
  const region = Object.keys(regions).find((key) =>
    regions[key].includes(iso),
  )!;
  return {
    iso,
    lat,
    lon,
    region,
    city: team.code === "RIO" ? "Rio de Janeiro" : team.name,
    country: team.country === "USA" ? "United States" : team.country,
  };
});
// A geographic loop, west to east across the world, with each country kept together.
// Country blocks and their entry/exit cities balance nearby stops with ocean crossings.
// Enter the US on the Pacific coast. Around Houston, right goes east and left goes west.
// Team codes are explicit: roster positions remain stable for saved selections.
const countryRoutes = [
  ["SEA", "LAX", "DAL", "HOU", "MIA", "ATL", "CHI", "NYC"],
  ["TOR", "VAN"],
  ["GDL", "MEX"],
  ["BOG"],
  ["UIO"],
  ["LIM"],
  ["SCL"],
  ["BUE"],
  ["MVD"],
  ["SAN", "SAO", "RIO"],
  ["CPT", "JNB"],
  ["LOS"],
  ["ACC"],
  ["DKR"],
  ["RAK", "CAS"],
  ["LIS", "OPO"],
  ["SEV", "MAD", "VLC", "BCN"],
  ["MRS", "PAR"],
  ["LON", "MAN", "LIV"],
  ["GLA"],
  ["AMS"],
  ["BRU"],
  ["DOR", "BER", "MUN"],
  ["MIL", "TRN", "ROM", "NAP"],
  ["ATH"],
  ["IST"],
  ["CAI"],
  ["RUH"],
  ["DOH"],
  ["BOM", "CCU"],
  ["SEL"],
  ["OSA", "TYO"],
  ["SYD"],
];
export const countryGroups = countryRoutes.map((codes) =>
  codes.map((code) => teams.findIndex((team) => team.code === code)),
);

/** Stable browsing order; saved team IDs always remain the original roster IDs. */
export const teamOrder = countryGroups.flat();
export function stepTeam(team: number, step: number) {
  const index = Math.max(0, teamOrder.indexOf(team));
  return teamOrder[
    (((index + step) % teamOrder.length) + teamOrder.length) % teamOrder.length
  ];
}
