/**
 * Corrects `elevation_ft` in data/airports.json from OurAirports, without the rest
 * of the refresh (scripts/elevation.ts has the rules; refresh_ourairports.ts applies
 * the same step every week).
 *
 * Usage:
 *   npx tsx scripts/fix_elevations.ts [--csv data_source/ourairports_latest.csv] [--write]
 *
 * Without --write it only prints what would change.
 */

import fs from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { applyElevations, buildElevationIndex, ElevationRow, ElevationTarget } from './elevation';

const ROOT = path.join(__dirname, '..');
const AIRPORTS_JSON = path.join(ROOT, 'data/airports.json');

function argValue(name: string): string | undefined {
    const i = process.argv.indexOf(name);
    return i >= 0 ? process.argv[i + 1] : undefined;
}

/** Same format as refresh_ourairports.ts: two-space indent, non-ASCII escaped. */
function toAsciiJson(value: unknown): string {
    return JSON.stringify(value, null, 2).replace(/[\u0080-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

const csvPath = argValue('--csv') ?? path.join(ROOT, 'data_source/ourairports_latest.csv');
const rows = parse(fs.readFileSync(csvPath, 'utf8'), { columns: true, skip_empty_lines: true }) as ElevationRow[];
const data = JSON.parse(fs.readFileSync(AIRPORTS_JSON, 'utf8')) as ElevationTarget[];
const stats = applyElevations(data, buildElevationIndex(rows));
console.log(`elevation_ft from ${path.relative(ROOT, csvPath)} (${rows.length} rows):`, stats);

if (process.argv.includes('--write')) {
    fs.writeFileSync(AIRPORTS_JSON, toAsciiJson(data) + '\n');
    console.log(`Wrote ${path.relative(ROOT, AIRPORTS_JSON)}`);
} else {
    console.log('(dry run; pass --write to save)');
}
