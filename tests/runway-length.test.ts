import airports from '../data/airports.json';
import { getAirportByIata, search } from '../src/index';
import { getRunways } from '../src/runways';
import {
    applyRunwayLengths, createRunwayLookup, isPlausibleRunwayLength,
    type RunwayAirportRow, type RunwayLengthRow, type RunwayLengthTarget,
} from '../scripts/runway_length';

const row = (fields: Partial<RunwayAirportRow>): RunwayAirportRow => ({
    ident: '', iata_code: '', icao_code: '', gps_code: '', latitude_deg: '0', longitude_deg: '0', ...fields,
});
const runway = (airport_ident: string, length_ft: string, closed = '0'): RunwayLengthRow => ({ airport_ident, length_ft, closed });
const airport = (fields: Partial<RunwayLengthTarget>): RunwayLengthTarget => ({
    iata: '', icao: 'XXXA', latitude: 0, longitude: 0, type: 'medium_airport', runway_length: null, ...fields,
});
const apply = (target: RunwayLengthTarget, runways: RunwayLengthRow[], source: Partial<RunwayAirportRow> = {}) => {
    const stats = applyRunwayLengths([target], createRunwayLookup([row({ ident: 'XXXA', ...source })], runways));
    return { length: target.runway_length, stats };
};

describe('scripts/runway_length', () => {
    test('takes the longest open runway for existing and blank values', () => {
        const runways = [runway('XXXA', '5000'), runway('XXXA', '12000', '1'), runway('XXXA', '9000')];
        expect(apply(airport({ runway_length: 2743 }), runways)).toMatchObject({ length: 9000, stats: { updated: 1 } });
        expect(apply(airport({}), runways)).toMatchObject({ length: 9000, stats: { filled: 1 } });
        expect(apply(airport({ runway_length: 9000 }), runways)).toMatchObject({ length: 9000, stats: { unchanged: 1 } });
    });

    test('keeps the current value when OurAirports has no usable length', () => {
        const current = () => airport({ runway_length: 4000 });
        expect(apply(current(), []).length).toBe(4000);
        expect(apply(current(), [runway('XXXA', '')]).length).toBe(4000);
        expect(apply(current(), [runway('XXXA', '9000', '1')]).length).toBe(4000);
        expect(apply(current(), [runway('XXXA', '265')]).length).toBe(4000);
        expect(apply(current(), [runway('XXXA', '9000')], { latitude_deg: '20' }).length).toBe(4000);
    });

    test('clears an impossible value without a replacement, but not short ones at heliports', () => {
        expect(apply(airport({ runway_length: -10 }), [])).toMatchObject({ length: null, stats: { cleared: 1 } });
        expect(apply(airport({ runway_length: 18000 }), []).length).toBeNull();
        expect(apply(airport({ type: 'heliport' }), [runway('XXXA', '80')]).length).toBe(80);
    });

    test('an override wins over OurAirports, in the runway list too', () => {
        const target = airport({ icao: 'LEVC', runway_length: 8858 });
        const lookup = createRunwayLookup([row({ ident: 'LEVC' })], [runway('LEVC', '8858'), runway('LEVC', '5394', '1')]);
        applyRunwayLengths([target], lookup);
        expect(target.runway_length).toBe(10548);
        expect(lookup(target).map(r => r.length_ft)).toEqual(['10548', '5394']);
    });

    test('runways stay longest first when another is longer than the override', () => {
        const lookup = createRunwayLookup([row({ ident: 'LEVC' })], [runway('LEVC', '12000'), runway('LEVC', '11000')]);
        const target = airport({ icao: 'LEVC' });
        expect(lookup(target).map(r => r.length_ft)).toEqual(['11000', '10548']);
        applyRunwayLengths([target], lookup);
        expect(target.runway_length).toBe(11000);
    });

    test('an override also applies without a usable runway', () => {
        for (const runways of [[], [runway('LEVC', '8858', '1')]]) {
            const target = airport({ icao: 'LEVC', runway_length: 8858 });
            applyRunwayLengths([target], createRunwayLookup([row({ ident: 'LEVC' })], runways));
            expect(target.runway_length).toBe(10548);
        }
    });
});

describe('runway_length data (#294)', () => {
    // Fails when only one of the two was refreshed: run `npm run refresh:runways`.
    test('agrees with the longest open runway in getRunways()', async () => {
        const different: string[] = [];
        for (const { iata, icao, type, runway_length } of airports) {
            const code = icao || iata;
            if (!code) continue;
            const longest = (await getRunways(code)).find(r => !r.closed)?.length_ft ?? null;
            if (longest !== null && isPlausibleRunwayLength(longest, type) && longest !== runway_length) {
                different.push(`${code}: ${runway_length}, getRunways() ${longest}`);
            }
        }
        expect(different).toEqual([]);
    });

    test('every value is plausible', () => {
        expect(airports.filter(a => a.runway_length !== null && !isPlausibleRunwayLength(a.runway_length, a.type))).toEqual([]);
    });

    test.each([
        ['IST', 13451], ['TPE', 12008], ['KUL', 13530], ['BUF', 8829], ['LST', 6499], // were metres or truncated
        ['VLC', 10548], ['MLA', 11627], // overridden
    ])('%s is %i ft, as in getRunways()', async (iata, length) => {
        const [found] = await getAirportByIata(iata);
        expect(found.runway_length).toBe(length);
        expect((await getRunways(iata))[0].length_ft).toBe(length);
    });

    test.each([['Paris', 'CDG'], ['Istanbul', 'IST'], ['Belfast', 'BFS']])('search(%s) starts with %s', async (query, iata) => {
        expect((await search(query))[0]).toMatchObject({ iata });
    });
});
