import type { Airport } from '../types/index';

const lib = require('../lib/index.js');

/** Awaits a call that should fail and returns its error. */
async function errorOf(call: () => Promise<unknown>): Promise<Error & { code?: string; codes?: string[] }> {
    try {
        await call();
    } catch (error) {
        return error as Error;
    }
    throw new Error('expected the call to throw');
}

/** Functions that return null for an unknown airport in v4 and throw in v5. */
const NULL_IN_V4: Array<[string, () => Promise<unknown>, string[]]> = [
    ['calculateDistance', () => lib.calculateDistance('LHR', 'ZZZ'), ['ZZZ']],
    ['distanceAndBearing', () => lib.distanceAndBearing('ZZZ', 'QXX'), ['ZZZ', 'QXX']],
    ['getUtcOffset', () => lib.getUtcOffset('ZZZ'), ['ZZZ']],
    ['getLocalTime', () => lib.getLocalTime('ZZZ'), ['ZZZ']],
    ['convertAirportTime', () => lib.convertAirportTime('ZZZ', 'LHR'), ['ZZZ']],
    ['formatAirportTime', () => lib.formatAirportTime('ZZZ'), ['ZZZ']],
    ['getAirportLinks', () => lib.getAirportLinks('ZZZ'), ['ZZZ']],
];

/** Lists that throw without matches in v4 and return [] in v5. */
const THROWS_IN_V4: Array<[string, () => Promise<unknown>]> = [
    ['getAirportByCountryCode', () => lib.getAirportByCountryCode('XX')],
    ['getAirportByContinent', () => lib.getAirportByContinent('XX')],
    ['getLargestAirportsByContinent', () => lib.getLargestAirportsByContinent('XX')],
];

afterEach(() => lib.setFutureFlags({ v5_notFound: undefined }));

describe('Typed errors (#254)', () => {
    test.each<[string, () => Promise<unknown>, string[]]>([
        ['getAirportByIata', () => lib.getAirportByIata('zzz'), ['ZZZ']],
        ['getAirportByIcao', () => lib.getAirportByIcao('QQQQ'), ['QQQQ']],
        ['getAirportByFaaCode', () => lib.getAirportByFaaCode('ZZZ'), ['ZZZ']],
        ['getAirportByAnyCode', () => lib.getAirportByAnyCode('ZZZ'), ['ZZZ']],
        ['getAirportStatsByCountry', () => lib.getAirportStatsByCountry('XX'), ['XX']],
        ['getAirportStatsByContinent', () => lib.getAirportStatsByContinent('XX'), ['XX']],
        ['calculateDistanceMatrix', () => lib.calculateDistanceMatrix(['LHR', 'ZZZ']), ['ZZZ']],
        ['getRouteGeoJSON', () => lib.getRouteGeoJSON(['ZZZ', 'LHR']), ['ZZZ']],
        ['isAirportOperational', () => lib.isAirportOperational('ZZZ'), ['ZZZ']],
    ])('%s throws AirportNotFoundError', async (_name, call, codes) => {
        const error = await errorOf(call);
        expect(error).toBeInstanceOf(Error);
        expect(error).toBeInstanceOf(lib.AirportNotFoundError);
        expect(error).toMatchObject({ name: 'AirportNotFoundError', code: 'AIRPORT_NOT_FOUND', codes });
    });

    test.each<[string, () => Promise<unknown>]>([
        ['a malformed code', () => lib.getAirportByIata('12')],
        ['a bad filter', () => lib.findAirports({ nope: 1 })],
        ['a bad coordinate', () => lib.findNearestAirport(100, 0)],
        ['a bad date', () => lib.getLocalTime('LHR', 'nope')],
        ['a short query', () => lib.search('a')],
        ['an unknown tool', () => lib.executeTool('nope')],
        ['bad tool arguments', () => lib.executeTool('getAirportByIata', {})],
    ])('%s throws ValidationError', async (_name, call) => {
        const error = await errorOf(call);
        expect(error).toBeInstanceOf(lib.ValidationError);
        expect(error).toMatchObject({ name: 'ValidationError', code: 'INVALID_ARGUMENT' });
    });

    test('messages are unchanged', async () => {
        expect((await errorOf(() => lib.getAirportByIata('ZZZ'))).message).toBe('No data found for IATA code: ZZZ');
        expect(String(await errorOf(() => lib.getAirportByIata('ZZZ')))).toBe('AirportNotFoundError: No data found for IATA code: ZZZ');
    });
});

describe('v5_notFound (#254)', () => {
    test.each(NULL_IN_V4)('%s: null by default, throws with the flag', async (_name, call, codes) => {
        lib.setFutureFlags({ v5_notFound: false });
        expect(await call()).toBeNull();
        lib.setFutureFlags({ v5_notFound: true });
        expect(await errorOf(call)).toMatchObject({ code: 'AIRPORT_NOT_FOUND', codes });
    });

    test.each(THROWS_IN_V4)('%s: throws by default, [] with the flag', async (_name, call) => {
        lib.setFutureFlags({ v5_notFound: false });
        expect(await errorOf(call)).toMatchObject({ code: 'AIRPORT_NOT_FOUND', codes: ['XX'] });
        lib.setFutureFlags({ v5_notFound: true });
        expect(await call()).toEqual([]);
    });

    test('the flag changes nothing for airports that exist, or for invalid input', async () => {
        lib.setFutureFlags({ v5_notFound: true });
        expect(Math.round(await lib.calculateDistance('LHR', 'JFK'))).toBe(5541);
        expect((await lib.getAirportByCountryCode('SG')).map((a: Airport) => a.iata)).toContain('SIN');
        expect(await errorOf(() => lib.getAirportByCountryCode('XXX'))).toMatchObject({ code: 'INVALID_ARGUMENT' });
        expect(await lib.getMultipleAirports(['ZZZ'])).toEqual([null]);
    });

    test('rejects unknown flags and values', () => {
        for (const bad of [null, [], 'x', { v5_other: true }, { v5_notFound: 'yes' }]) {
            expect(() => lib.setFutureFlags(bad)).toThrow(lib.ValidationError);
        }
    });
});

describe('Deprecation warnings (#254)', () => {
    let warnings: Array<{ message: string; options: unknown }>;
    const original = process.emitWarning;
    beforeEach(() => {
        warnings = [];
        process.emitWarning = ((message: string, options: unknown) => { warnings.push({ message, options }); }) as typeof process.emitWarning;
    });
    afterEach(() => { process.emitWarning = original; });

    test('warn once per function, and only when the result will change', async () => {
        await lib.calculateDistance('LHR', 'JFK');
        expect(warnings).toEqual([]);
        for (const [, call] of [...NULL_IN_V4, ...THROWS_IN_V4]) {
            await call().catch(() => {});
            await call().catch(() => {});
        }
        expect(warnings.map(w => /js: (\w+)\(\)/.exec(w.message)![1])).toEqual([...NULL_IN_V4, ...THROWS_IN_V4].map(([name]) => name));
        expect(warnings[0].options).toEqual({ type: 'DeprecationWarning', code: 'AIRPORT_DATA_V5_NOT_FOUND' });
    });

    test('choosing either behaviour silences them', async () => {
        const lite = require('../lib/lite.js'); // its own copy, so nothing has been warned about yet
        lite.setFutureFlags({ v5_notFound: false });
        expect(await lite.getLocalTime('ZZZ')).toBeNull();
        lite.setFutureFlags({ v5_notFound: true });
        await expect(lite.getLocalTime('ZZZ')).rejects.toThrow('Airport not found for code: ZZZ');
        expect(warnings).toEqual([]);
    });
});
