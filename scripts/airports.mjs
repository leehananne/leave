#!/usr/bin/env node
/**
 * Rebuilds the airport lists: every airport with scheduled flights, by country. Source: OurAirports, public domain.
 *   src/lib/data/airports.json        codes only. The chat intake checks Claude's airport codes against it (D-018).
 *   src/lib/data/airport-names.json   with city and airport names, for the place search (D-021).
 *
 *   node scripts/airports.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SOURCE = "https://davidmegginson.github.io/ourairports-data/";
const data = (file) => fileURLToPath(new URL(`../src/lib/data/${file}`, import.meta.url));

/** The city travellers know an airport by, where OurAirports gives the town it stands in. Tokyo, London etc. are in metros.ts. */
const CITY = Object.fromEntries(`
DPS Bali, LOP Lombok, KNO Medan, DJJ Jayapura, BDJ Banjarmasin, SOC Solo, YIA Yogyakarta, USM Koh Samui, CXR Nha Trang, KTI Phnom Penh, KOS Sihanoukville,
SAI Siem Reap, MFM Macau, GOI Goa, GOX Goa, SAG Shirdi, BWA Lumbini, NGO Nagoya, FSZ Shizuoka, KCZ Kochi, SDJ Sendai, IBR Ibaraki, AKJ Asahikawa,
MZG Penghu, YNY Yangyang, CRK Clark, SFS Subic Bay, ILO Iloilo, LXA Lhasa, XNN Xining, JHG Xishuangbanna, MCY Sunshine Coast, NTL Newcastle,
LIH Kauai, OGG Maui, KOA Kona, HNL Honolulu, BOB Bora Bora, PPT Tahiti, RAR Rarotonga, ROR Palau, EDI Edinburgh, IOM Isle of Man, NOC Knock,
BRU Brussels, OST Ostend, CGN Cologne, FMO Münster, LEJ Leipzig, PAD Paderborn, FKB Karlsruhe, KSF Kassel, KRK Kraków, WMI Warsaw, OSR Ostrava,
GRZ Graz, LJU Ljubljana, ZAG Zagreb, TIA Tirana, SKP Skopje, OTP Bucharest, ATH Athens, CFU Corfu, CHQ Chania, EFL Kefalonia, JTR Santorini,
KGS Kos, VCE Venice, FLR Florence, GOA Genoa, TRN Turin, TRS Trieste, VRN Verona, NAP Naples, SUF Lamezia, MLA Malta, LYS Lyon, MRS Marseille,
LIL Lille, BSL Basel, MAH Menorca, IBZ Ibiza, FUE Fuerteventura, ACE Lanzarote, LPA Gran Canaria, OVD Asturias, RMU Murcia, ADB Izmir, COV Adana,
DJE Djerba, SID Sal, BVC Boa Vista, VXE São Vicente, MRU Mauritius, RUN Réunion, LLW Lilongwe, MQP Kruger, JRO Kilimanjaro, ISB Islamabad,
EBL Erbil, NUM Neom, RSI Red Sea, IPC Easter Island, GPS Galápagos, BRC Bariloche, MVD Montevideo, CAY Cayenne, RTB Roatán, SJD Los Cabos,
BJX Guanajuato, VRA Varadero, ANU Antigua, GND Grenada, SKB St Kitts, STT St Thomas, SVD St Vincent, AUA Aruba, BON Bonaire, CUR Curaçao,
TAB Tobago, BDA Bermuda, KUT Kutaisi, FRA Frankfurt, HHN Hahn, XSP Singapore, MBW Moorabbin, CNI Changhai
`.trim().split(/,\s*/).map((s) => [s.slice(0, 3), s.slice(4)]));

/** The cities people fly to most, to list before other large airports. OurAirports has no passenger numbers. */
const BUSY = new Set(`
BCN MAD LIS OPO AGP PMI SVQ VLC CDG NCE LYS FCO MXP VCE NAP FLR LHR MAN EDI DUB AMS BRU FRA MUC BER HAM ZRH GVA VIE PRG BUD WAW KRK ATH JTR HER CPH ARN OSL BGO TOS HEL RVN
KEF IST AYT TBS GYD EVN SOF OTP BEG ZAG DBV SPU LJU TLL RIX VNO MLA LCA DXB AUH DOH MCT AMM TLV BEY RUH JED BAH KWI CAI HRG LXR RAK CMN TUN CPT JNB NBO JRO ZNZ ADD KGL VFA WDH MRU SEZ RUN TNR
DEL BOM BLR MAA HYD CCU COK GOI JAI DAC ISB KHI LHE PBH KTM CMB MLE RGN MDL PNH SAI VTE LPQ BWN BKI KCH PEN LGK JHB IPH HAN SGN DAD CXR PQC HKT CNX KBV USM CEI HDY MNL CEB PPS MPH KLO
DPS CGK SUB JOG YIA LOP LBJ KNO BTH HKG MFM TPE KHH RMQ PVG PEK CAN SZX CTU TFU XIY KMG LJG HGH CKG XMN HRB LXA ICN PUS CJU HND KIX CTS FUK OKA NGO HIJ KOJ SDJ KMQ ULN TAS SKD ALA NQZ
SYD MEL PER BNE OOL CNS ADL HBA DRW AKL ZQN CHC WLG NAN PPT NOU HNL OGG JFK LAX SFO SEA LAS ORD BOS MIA MCO IAD ATL DFW DEN SAN AUS MSY PHX PHL ANC YVR YYZ YUL YYC YYT
MEX CUN SJD GDL SJO LIR PTY HAV PUJ SJU MBJ NAS BGI AUA UVF BOG CTG MDE UIO GPS LIM CUZ SCL EZE BRC USH GRU GIG MVD LPB
`.trim().split(/\s+/));

/** One CSV line, with quoted fields ("" is an escaped quote). */
const fields = (line) => [...line.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].map((m) => m[1].replace(/^"|"$/g, "").replaceAll('""', '"'));

/** A CSV file as objects. */
async function table(file) {
  const res = await fetch(SOURCE + file);
  if (!res.ok) throw new Error(`${SOURCE}${file}: ${res.status}`);
  const [head, ...lines] = (await res.text()).trim().split(/\r?\n/);
  const names = fields(head);
  return lines.map((l) => Object.fromEntries(fields(l).map((v, i) => [names[i], v])));
}

// Names the app already uses, read from the source as text: city → codes in places.ts and metros.ts.
const known = {};
for (const m of readFileSync(data("places.ts"), "utf8").matchAll(/label: "([^"]+)", codes: \[([^\]]+)\]/g))
  for (const code of m[2].match(/[A-Z]{3}/g)) known[code] = m[1];
for (const m of readFileSync(data("metros.ts"), "utf8").matchAll(/metro\("([^"]+)", "[A-Z]{2}", "([A-Z ]+)"/g))
  for (const code of m[2].split(" ")) known[code] = m[1];

const plain = (s) => s.replace(/\s*\([^)]*\)?/g, "").replace(/[|;]/g, " ").replace(/\s+/g, " ").trim();
/** "Paris (Roissy-en-France, Val-d'Oise)" → "Paris". */
const cityOf = (a) => known[a.iata_code] ?? CITY[a.iata_code] ?? (plain(a.municipality).split(/[,/]/)[0].trim() || airportName(a, ""));
/** "Tokyo Haneda International Airport" → "Haneda"; "" when that leaves nothing but the city. */
function airportName(a, city) {
  const name = plain(a.name).split(" / ")[0].replace(/\b(International|Intl\.?|Regional|Municipal|Domestic)\b(?= *(Airport|$))/gi, "").replace(/\b(Airport|Airfield|Aerodrome)\b/gi, "").replace(/\s+/g, " ").trim();
  const rest = city && name.toLowerCase().startsWith(city.toLowerCase()) ? name.slice(city.length).replace(/^[\s\-–/,]+/, "") : name;
  return rest.trim();
}
const km = (a, b) => {
  const r = Math.PI / 180, [la, lb] = [a.latitude_deg * r, b.latitude_deg * r];
  return 12742 * Math.asin(Math.sqrt(Math.sin((la - lb) / 2) ** 2 + Math.cos(la) * Math.cos(lb) * Math.sin(((a.longitude_deg - b.longitude_deg) * r) / 2) ** 2));
};

const [airports, countries, regions] = await Promise.all(["airports.csv", "countries.csv", "regions.csv"].map(table));
const byCountry = {};
for (const a of airports) {
  if (a.scheduled_service !== "yes" || !/^[A-Z]{3}$/.test(a.iata_code) || !/_airport$/.test(a.type)) continue;
  (byCountry[a.iso_country] ??= new Map()).set(a.iata_code, a);
}
const codes = Object.keys(byCountry).sort();

const list = codes.map((c) => `  "${c}": "${[...byCountry[c].keys()].sort().join(" ")}"`);
writeFileSync(data("airports.json"), `{\n${list.join(",\n")}\n}\n`);

const names = codes.map((c) => {
  const all = [...byCountry[c].values()].map((a) => ({ a, city: cityOf(a) }));
  const rows = all.map(({ a, city }) => {
    // Two towns with one name (Portland, Maine and Portland, Oregon) are told apart by region.
    const twin = !known[a.iata_code] && all.some((b) => b.city === city && b.a !== a && km(a, b.a) > 100);
    const region = twin && plain(regions.find((r) => r.code === a.iso_region)?.name ?? "");
    return [a.iata_code, region ? `${city}, ${region}` : city, airportName(a, city), BUSY.has(a.iata_code) ? "b" : a.type[0]].join("|");
  });
  return `  ${JSON.stringify(c)}: ${JSON.stringify([countries.find((x) => x.code === c)?.name ?? c, ...rows.sort()].join(";"))}`;
});
writeFileSync(data("airport-names.json"), `{\n${names.join(",\n")}\n}\n`);
console.log(`${codes.reduce((n, c) => n + byCountry[c].size, 0)} airports in ${codes.length} countries`);
