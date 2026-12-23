/**
 * Builds src/runways.data.json, the data of `airport-data-js/runways`, from the OurAirports
 * runway export (public domain) for the airports in data/airports.json.
 * Run it after adding airports, so that their codes are known to that entry point.
 *
 * Usage: npm run refresh:runways [-- <local airports.csv> <local runways.csv>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { parse } from 'csv-parse/sync';
import type { RunwaySurfaceType } from '../src/runways';
import { loadText } from './refresh_ourairports';

const SOURCE = 'https://davidmegginson.github.io/ourairports-data';
const ROOT = path.join(__dirname, '..');
const OUTPUT = path.join(ROOT, 'src/runways.data.json');
/** A code can be reused for another airport, so the position has to agree too. */
const MAX_OFFSET_DEGREES = 0.5;
/** Fewer than this means the source is truncated or changed shape. */
const MIN_RUNWAYS = 15_000;

interface AirportRow {
    ident: string;
    iata_code: string;
    icao_code: string;
    gps_code: string;
    latitude_deg: string;
    longitude_deg: string;
}

interface RunwayRow {
    airport_ident: string;
    length_ft: string;
    width_ft: string;
    surface: string;
    lighted: string;
    closed: string;
    le_ident: string;
    he_ident: string;
}

interface AirportRecord {
    iata: string;
    icao: string;
    latitude: number;
    longitude: number;
}

/** Words of the free-text surface column, including the ICAO and FAA abbreviations. */
const SURFACE_WORDS: Array<[RunwaySurfaceType, string]> = [
    ['asphalt', 'ASP ASPH ASPHALT ASPHAULT ASFALT BIT BITUM BITUMEN BITUMINOUS TARMAC TAR CHIPSEAL'],
    ['concrete', 'CON CONC CONCRETE'],
    ['paved', 'PEM PAVED SEALED MAC MACADAM COP'],
    ['gravel', 'GRAVEL GRVL GVL GRV GRAV OILGRAVEL PIÇARRA PIÇ CORAL COR ROCK STONE LIMESTONE CALICHE CINDERS SHELLS SLAG HARDCORE'],
    ['grass', 'GRASS GRASSED GRS GRAS GRAAS TURF TURFH SOD HERBE ERBA'],
    ['dirt', 'DIRT EARTH GRE CLAY CLA SAND SANDY SAN SILT SILTY SOIL GROUND LAT LOAM UNPAVED'],
    ['water', 'WATER WAT'],
    ['ice', 'ICE SNOW SNO'],
    ['other', 'MATS MET METAL MTAL PSP PIERCED STEEL ALUMINUM ALUM WOOD ROOF ROOFTOP DECK BRICK BRI'],
];
const SURFACE_BY_WORD = new Map(SURFACE_WORDS.flatMap(([type, words]) => words.split(' ').map(word => [word, type] as const)));

/** The surface group: the first material named, or `paved` for asphalt combined with concrete. */
export function surfaceType(surface: string): RunwaySurfaceType {
    const types = surface.toUpperCase().split(/[^A-ZÀ-Ý]+/)
        .map(word => SURFACE_BY_WORD.get(word))
        .filter(type => type !== undefined);
    if (types.includes('asphalt') && types.includes('concrete')) return 'paved';
    return types[0] ?? 'unknown';
}

/** A length in feet; blank, zero and negative cells are unknown. */
function feet(value: string): number | null {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
}

async function main(): Promise<void> {
    const [airportsCsv, runwaysCsv] = await Promise.all([
        loadText(process.argv[2], `${SOURCE}/airports.csv`),
        loadText(process.argv[3], `${SOURCE}/runways.csv`),
    ]);
    const rowsByCode = new Map<string, AirportRow[]>();
    for (const row of parse(airportsCsv, { columns: true, bom: true }) as AirportRow[]) {
        for (const code of new Set([row.ident, row.icao_code, row.gps_code, row.iata_code])) {
            if (!code) continue;
            const rows = rowsByCode.get(code);
            if (rows) rows.push(row);
            else rowsByCode.set(code, [row]);
        }
    }
    const runwaysByIdent = new Map<string, RunwayRow[]>();
    for (const row of parse(runwaysCsv, { columns: true, bom: true }) as RunwayRow[]) {
        const rows = runwaysByIdent.get(row.airport_ident);
        if (rows) rows.push(row);
        else runwaysByIdent.set(row.airport_ident, [row]);
    }

    const airports = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/airports.json'), 'utf8')) as AirportRecord[];
    const perAirport = airports.map(({ iata, icao, latitude, longitude }) => {
        // Entries for one place can repeat (such as a closed duplicate); take the first with runways.
        const source = [...(rowsByCode.get(icao) ?? []), ...(rowsByCode.get(iata) ?? [])].find(row =>
            runwaysByIdent.has(row.ident)
            && Math.abs(Number(row.latitude_deg) - latitude) < MAX_OFFSET_DEGREES
            // Wrapped, so 179.9 and -179.9 are 0.2 degrees apart.
            && Math.abs((Number(row.longitude_deg) - longitude + 540) % 360 - 180) < MAX_OFFSET_DEGREES);
        const rows = source ? runwaysByIdent.get(source.ident)! : [];
        return [...rows].sort((a, b) =>
            Number(a.closed) - Number(b.closed) || (feet(b.length_ft) ?? 0) - (feet(a.length_ft) ?? 0));
    });

    const runways = perAirport.flat();
    if (runways.length < MIN_RUNWAYS) {
        throw new Error(`Only ${runways.length} runways matched; expected at least ${MIN_RUNWAYS}. Not writing.`);
    }
    const columns = {
        iata: airports.map(a => a.iata),
        icao: airports.map(a => a.icao),
        runways: perAirport.map(rows => rows.length),
        le_ident: runways.map(r => r.le_ident.trim()),
        he_ident: runways.map(r => r.he_ident.trim()),
        length_ft: runways.map(r => feet(r.length_ft)),
        width_ft: runways.map(r => feet(r.width_ft)),
        surface: runways.map(r => r.surface.trim()),
        surface_type: runways.map(r => surfaceType(r.surface)),
        lighted: runways.map(r => Number(r.lighted === '1')),
        closed: runways.map(r => Number(r.closed === '1')),
    };
    const gzip = gzipSync(JSON.stringify(columns), { level: 9 }).toString('base64');
    fs.writeFileSync(OUTPUT, JSON.stringify({ gzip }));
    console.log(`Wrote ${runways.length} runways of ${perAirport.filter(rows => rows.length > 0).length} airports to ${path.relative(ROOT, OUTPUT)} (${Math.round(gzip.length / 1024)} KB base64)`);
}

if (require.main === module) {
    main().catch(err => {
        console.error('Error building runways:', err);
        process.exit(1);
    });
}
