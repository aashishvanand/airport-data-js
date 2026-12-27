import type { AirportSearchResult } from '../types/index';
import { SearchIndex } from '../src/search_index';

const lib = require('../lib/index.js');

describe('search index (#249)', () => {
    // Searches limited to a small country score every row of it; searches of the whole
    // dataset go through the index. Both must agree on that country's airports.
    test.each([
        'changi', 'singapore', 'si', 'air base', 'base air', 'seletar', 'sin', 'WSSS', 'ws', 'ngapor',
        'singapor', 'singapoer', 'changy', 'tengah air bse', 'sembawang', 'paya lebar', 'lebar paya',
    ])('indexed and scanned results agree for "%s"', async query => {
        const all: AirportSearchResult[] = await lib.search(query, { limit: 100 });
        const scanned: AirportSearchResult[] = await lib.search(query, { limit: 100, country_code: 'SG' });
        const indexed = all.filter(a => a.country_code === 'SG');
        // Above the limit, the whole-dataset list is cut off, so compare what it kept.
        expect(indexed).toEqual(all.length < 100 ? scanned : scanned.slice(0, indexed.length));
    });

    test('typo matches fill up a short list of exact matches', async () => {
        const results: AirportSearchResult[] = await lib.search('heathrow', { limit: 100 });
        const types = results.map(r => r.matchType);
        expect(results[0].iata).toBe('LHR');
        expect(types.lastIndexOf('name')).toBeLessThan(types.indexOf('fuzzy') === -1 ? Infinity : types.indexOf('fuzzy'));
        expect((await lib.search('frankfrut'))[0].iata).toBe('FRA');
    });

    test('control characters in a query do not match across fields', async () => {
        expect((await lib.search('lhr\negll')).map((a: AirportSearchResult) => a.matchType)).not.toContain('iata');
    });

    const rows = [
        { name: 'alpha field', nameTokens: ['alpha', 'field'], city: 'springfield' },
        { name: 'beta', nameTokens: ['beta'], city: '' },
        { name: 'gamma alpine strip', nameTokens: ['gamma', 'alpine', 'strip'], city: 'alp' },
    ];
    const index = new SearchIndex(rows, [{ iata: 'ALF', icao: 'KALF' }, { iata: '', icao: 'BETA' }, { iata: 'GAM', icao: '' }]);
    const sorted = (found: Set<number>) => [...found].sort();

    test('finds rows by substring, word start and code, including the last row', () => {
        expect(sorted(index.exactCandidates('field', ['field'], 'FIELD'))).toEqual([0]);
        expect(sorted(index.exactCandidates('alp', ['alp'], 'ALP'))).toEqual([0, 2]);
        expect(sorted(index.exactCandidates('strip gamma', ['strip', 'gamma'], 'STRIP GAMMA'))).toEqual([2]);
        expect(sorted(index.exactCandidates('ka', ['ka'], 'KA'))).toEqual([0]);
        expect(sorted(index.exactCandidates('zz', ['zz'], 'ZZ'))).toEqual([]);
    });

    test('finds rows within the typo budget', () => {
        expect(sorted(index.typoCandidates('gama', ['gama'], 1))).toContain(2);
        expect(sorted(index.typoCandidates('sprngfeld', ['sprngfeld'], 2))).toContain(0);
        expect(sorted(index.typoCandidates('xyzw', ['xyzw'], 1))).toEqual([]);
    });
});
