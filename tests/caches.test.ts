import type { AirportFilters } from '../types/index';
import { BoundedCache } from '../src/bounded_cache';

const lib = require('../lib/index.js');

describe('BoundedCache (#251)', () => {
    test('drops the least recently used entry when full', () => {
        const cache = new BoundedCache<number>(2);
        let created = 0;
        const get = (key: string) => cache.getOrCreate(key, () => ++created);
        get('a'); get('b');
        expect(get('a')).toBe(1); // 'b' is now the oldest
        get('c');
        expect(cache.size).toBe(2);
        expect(get('a')).toBe(1);
        expect(get('b')).toBe(4); // created again
    });

    test('caches null, and nothing when creation throws', () => {
        const cache = new BoundedCache<number | null>(2);
        let calls = 0;
        cache.getOrCreate('n', () => { calls++; return null; });
        cache.getOrCreate('n', () => { calls++; return null; });
        expect(calls).toBe(1);
        expect(() => cache.getOrCreate('x', () => { throw new Error('no'); })).toThrow('no');
        expect(cache.size).toBe(1);
    });
});

describe('formatAirportTime caching (#251)', () => {
    const date = '2026-07-01T12:00:00Z';

    test('does not mix up airports, locales or options', async () => {
        const cases = [
            ['LHR', { date }], ['JFK', { date }], ['LHR', { date, locale: 'de-DE' }],
            ['LHR', { date, timeStyle: 'full' }], ['LHR', { date, hour: 'numeric', hour12: true }], ['LHR', { date, hour: 'numeric', hour12: false }],
        ] as const;
        const first = [];
        for (const [code, options] of cases) first.push(await lib.formatAirportTime(code, options));
        expect(new Set(first).size).toBe(cases.length);
        for (let i = 0; i < cases.length; i++) expect(await lib.formatAirportTime(...cases[i])).toBe(first[i]);
    });

    test('NaN and Infinity are told apart', async () => {
        const format = (hour12: number) => lib.formatAirportTime('LHR', { date, hour: 'numeric', hour12: hour12 as any });
        expect(await format(NaN)).toBe(await lib.formatAirportTime('LHR', { date, hour: 'numeric', hour12: false }));
        expect(await format(Infinity)).toBe(await lib.formatAirportTime('LHR', { date, hour: 'numeric', hour12: true }));
    });

    test('Intl.Locale objects are told apart', async () => {
        const format = (tag: string) => lib.formatAirportTime('CDG', { date, dateStyle: 'full', locale: new Intl.Locale(tag) as any });
        expect(await format('fr-FR')).toContain('juillet');
        expect(await format('de-DE')).toContain('Juli');
    });
});

test.each<AirportFilters>([
    { country_code: 'GB' }, { type: 'heliport' }, { has_scheduled_service: true }, { min_runway_ft: 12000 },
    { country_code: 'US', type: 'large_airport', min_runway_ft: 10000 }, { city: 'London' }, { country_code: 'XX' }, { time: 'Europe/Kiev' },
])('getAirportCount(%o) equals the number of airports found', async filters => {
    expect(await lib.getAirportCount(filters)).toBe((await lib.findAirports(filters)).length);
});
