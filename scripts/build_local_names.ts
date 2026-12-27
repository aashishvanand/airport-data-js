/**
 * Extracts airport names written in non-Latin scripts (羽田空港, Шереметьево) from the
 * `keywords` column of OurAirports (public domain) into src/local_names.data.json, which
 * search uses. Keyed by IATA code, or ICAO code when there is none.
 *
 * Latin keywords are left out: they are several times larger, and mix real alternative
 * names with codes and nearby places.
 *
 * Usage: npm run refresh:local-names [-- <local airports.csv>]
 */

import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { hasLocalScript } from '../src/local_names';
import { loadText } from './refresh_ourairports';

const OURAIRPORTS_URL = 'https://davidmegginson.github.io/ourairports-data/airports.csv';
const ROOT = path.join(__dirname, '..');
const OUTPUT = path.join(ROOT, 'src/local_names.data.json');
/** A code can be reused for another airport, so the position has to agree too. */
const MAX_OFFSET_DEGREES = 0.5;
/** Fewer than this means the source changed shape, not that names were removed. */
const MIN_AIRPORTS = 250;

interface SourceRow {
    ident: string;
    iata_code: string;
    icao_code: string;
    latitude_deg: string;
    longitude_deg: string;
    keywords: string;
}

interface AirportRecord {
    iata: string;
    icao: string;
    latitude: number;
    longitude: number;
}

/** The non-Latin names in a keywords cell, without duplicates or invisible characters. */
function localNames(keywords: string): string[] {
    const names = keywords
        .split(/[,;،、|]/)
        .map(name => name.replace(/[\p{Cf}\p{Cc}]/gu, '').replace(/\s+/g, ' ').trim())
        .filter(hasLocalScript);
    return [...new Set(names)];
}

async function main(): Promise<void> {
    const rows = parse(await loadText(process.argv[2], OURAIRPORTS_URL), { columns: true, bom: true }) as SourceRow[];
    const byCode = new Map<string, SourceRow[]>();
    for (const row of rows) {
        if (!row.keywords) continue;
        for (const code of new Set([row.iata_code, row.icao_code, row.ident])) {
            if (code) byCode.set(code, [...(byCode.get(code) ?? []), row]);
        }
    }

    const airports = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/airports.json'), 'utf8')) as AirportRecord[];
    const result: Record<string, string[]> = {};
    for (const { iata, icao, latitude, longitude } of airports) {
        const row = [...(byCode.get(iata) ?? []), ...(byCode.get(icao) ?? [])].find(candidate =>
            Math.abs(Number(candidate.latitude_deg) - latitude) < MAX_OFFSET_DEGREES
            && Math.abs(Number(candidate.longitude_deg) - longitude) < MAX_OFFSET_DEGREES);
        const names = row ? localNames(row.keywords) : [];
        if (names.length > 0) result[iata || icao] = names;
    }

    const codes = Object.keys(result).sort();
    if (codes.length < MIN_AIRPORTS) {
        throw new Error(`Only ${codes.length} airports have local names; expected at least ${MIN_AIRPORTS}. Not writing.`);
    }
    const lines = codes.map(code => `${JSON.stringify(code)}: ${JSON.stringify(result[code])}`);
    fs.writeFileSync(OUTPUT, `{\n${lines.join(',\n')}\n}\n`);
    console.log(`Wrote names of ${codes.length} airports to ${path.relative(ROOT, OUTPUT)}`);
}

if (require.main === module) {
    main().catch(err => {
        console.error('Error building local names:', err);
        process.exit(1);
    });
}
