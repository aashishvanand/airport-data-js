import fs from 'node:fs';
import path from 'node:path';
import type { Runway } from '../types/runways';
import { surfaceType } from '../scripts/build_runways';

const { getRunways, AirportNotFoundError, ValidationError } = require('../lib/runways.js');
const airports = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/airports.json'), 'utf8')) as Array<{ iata: string; icao: string }>;

describe('airport-data-js/runways (#263)', () => {
    test('returns the runways of an airport, longest first', async () => {
        const runways: Runway[] = await getRunways('LHR');
        expect(runways[0]).toEqual({
            ident: '09L/27R', le_ident: '09L', he_ident: '27R', length_ft: 12799, width_ft: 164,
            surface: 'ASP', surface_type: 'asphalt', lighted: true, closed: false,
        });
        expect(runways.map(r => r.ident)).toContain('09R/27L');
    });

    test('accepts IATA and ICAO codes in any case', async () => {
        const expected = await getRunways('JFK');
        expect(expected.length).toBe(4);
        for (const code of ['jfk', ' KJFK ', 'kjfk']) expect(await getRunways(code)).toEqual(expected);
    });

    test('returns copies', async () => {
        (await getRunways('SIN'))[0].length_ft = 1;
        expect((await getRunways('SIN'))[0].length_ft).toBeGreaterThan(10_000);
    });

    test('unknown codes and invalid input throw typed errors', async () => {
        await expect(getRunways('ZZZ')).rejects.toBeInstanceOf(AirportNotFoundError);
        await expect(getRunways('zzz')).rejects.toMatchObject({ code: 'AIRPORT_NOT_FOUND', codes: ['ZZZ'] });
        for (const bad of ['', 'A', 'ABCDE', '12', null, undefined, 5, ['LHR']]) {
            await expect(getRunways(bad)).rejects.toBeInstanceOf(ValidationError);
        }
    });

    test('knows every airport of the dataset, with valid and ordered rows', async () => {
        let withRunways = 0;
        let total = 0;
        const problems: string[] = [];
        for (const { iata, icao } of airports) {
            const code = icao || iata;
            if (!code) continue; // only an FAA code or none
            const runways: Runway[] = await getRunways(code);
            total += runways.length;
            if (runways.length > 0) withRunways++;
            runways.forEach((r, i) => {
                const previous = runways[i - 1];
                const valid = [r.length_ft, r.width_ft].every(n => n === null || n > 0)
                    && typeof r.lighted === 'boolean' && typeof r.closed === 'boolean' && typeof r.surface === 'string';
                const ordered = !previous || Number(previous.closed) < Number(r.closed)
                    || (previous.closed === r.closed && (previous.length_ft ?? 0) >= (r.length_ft ?? 0));
                if (!valid || !ordered) problems.push(`${code} ${r.ident}`);
            });
        }
        expect(problems).toEqual([]);
        expect(withRunways).toBeGreaterThan(13_000);
        expect(total).toBeGreaterThan(18_000);
    });

    test('CommonJS and ES module builds agree', async () => {
        const esm = await import(path.join(__dirname, '../lib/runways.mjs'));
        expect(await esm.getRunways('DXB')).toEqual(await getRunways('DXB'));
    });

    test('the default bundles do not contain runway data', () => {
        for (const file of ['lib/index.js', 'lib/index.mjs', 'dist/airport-data.min.js', 'dist/airport-data.lite.min.js']) {
            const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
            expect(source).not.toContain('payload.runways');
            expect(source).not.toContain('surface_type');
        }
    });

    test.each([
        ['ASP', 'asphalt'], ['ASPH-G', 'asphalt'], ['Bitumen', 'asphalt'], ['concrete', 'concrete'],
        ['ASPH/ CONC', 'paved'], ['PEM', 'paved'], ['TURF-DIRT', 'grass'], ['grassed brown clay', 'grass'],
        ['GRVL-DIRT', 'gravel'], ['Piçarra', 'gravel'], ['GRE', 'dirt'], ['WATER-E', 'water'], ['Snow', 'ice'],
        ['MATS', 'other'], ['UNK', 'unknown'], ['', 'unknown'], ['X', 'unknown'],
    ])('surface "%s" is %s', (surface, expected) => {
        expect(surfaceType(surface)).toBe(expected);
    });
});
