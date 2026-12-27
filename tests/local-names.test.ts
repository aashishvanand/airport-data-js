import type { Airport, AirportSearchResult } from '../types/index';
import { hasLocalScript, localCityCodes, normalizeLocal } from '../src/local_names';

const lib = require('../lib/index.js');
const lite = require('../lib/lite.js');
const codes = (airports: Airport[]) => airports.map(a => a.iata || a.icao);

describe('search in local scripts (#259)', () => {
    test.each([
        ['東京', ['HND', 'NRT']], ['Москва', ['SVO', 'DME', 'VKO']], ['москва', ['SVO', 'DME', 'VKO']],
        ['دبي', ['DXB']], ['서울', ['ICN', 'GMP']], ['Αθήνα', ['ATH']], ['ΑΘΗΝΑ', ['ATH']], ['กรุงเทพ', ['BKK', 'DMK']],
        ['दिल्ली', ['DEL']], ['תל אביב', ['TLV']], ['纽约', ['JFK', 'LGA', 'EWR']], ['ニューヨーク', ['JFK', 'LGA', 'EWR']], ['Бишкек', ['BSZ']], ['西安', ['XIY']],
    ])('city "%s" finds %j', async (query, expected) => {
        expect(codes(await lib.search(query))).toEqual(expect.arrayContaining(expected));
        expect(codes(await lib.getAirportsByCity(query))).toEqual(expect.arrayContaining(expected));
        expect(codes(await lib.getAutocompleteSuggestions(query))).toEqual(expect.arrayContaining(expected));
        expect(codes(await lite.search(query))).toEqual(expect.arrayContaining(expected));
    });

    test.each([
        ['羽田空港', 'HND'], ['成田', 'NRT'], ['Шереметьево', 'SVO'], ['аэропорт домодедово', 'DME'],
        ['北京首都', 'PEK'], ['上海浦东', 'PVG'], ['東京 Haneda', 'HND'],
    ])('airport "%s" finds %s first', async (query, expected) => {
        const [first]: AirportSearchResult[] = await lib.search(query);
        expect(first.iata).toBe(expected);
        expect(first.matchType).toBe('name');
    });

    test('suggestions work while typing', async () => {
        expect(codes(await lib.getAutocompleteSuggestions('Моск'))).toContain('SVO');
        expect(codes(await lib.getAutocompleteSuggestions('ニューヨ'))).toContain('JFK');
    });

    test('filters and limit apply', async () => {
        expect(await lib.search('東京', { country_code: 'US' })).toEqual([]);
        expect(await lib.search('東京', { limit: 1 })).toHaveLength(1);
        const scheduled: AirportSearchResult[] = await lib.search('Москва', { types: ['large_airport'], limit: 100 });
        expect(scheduled.every(a => a.type === 'large_airport')).toBe(true);
    });

    test('searchByName matches local airport names', async () => {
        expect(codes(await lib.searchByName('羽田'))).toEqual(['HND']);
    });

    test('mixed queries fall back to their Latin part, unknown names return nothing', async () => {
        expect(codes(await lib.search('飛行場 Heathrow'))[0]).toBe('LHR');
        for (const fn of ['search', 'searchByName', 'getAirportsByCity', 'getAutocompleteSuggestions']) {
            expect(await lib[fn]('存在しない町')).toEqual([]);
        }
        await expect(lib.search('京')).rejects.toThrow(/at least 2 letters or digits/);
        await expect(lib.search('!!!')).rejects.toThrow(/at least 2 letters or digits/);
    });

    test('one character is too short, even when it takes two UTF-16 units', async () => {
        await expect(lib.search('𠮷')).rejects.toThrow(/at least 2 letters or digits/);
        await expect(lib.searchByName('𠮷')).rejects.toThrow(/at least 2 letters or digits/);
    });

    test('a letter with a vowel mark is one character', async () => {
        await expect(lib.search('कि')).rejects.toThrow(/at least 2 letters or digits/);
        expect(codes(await lib.search('पुणे'))).toContain('PNQ');
    });

    test('a Tibetan subjoined consonant counts as a letter', async () => {
        expect(codes(await lib.search('སྤ'))).toContain('PBH');
        expect(codes(await lib.searchByName('སྤ'))).toContain('PBH');
        await expect(lib.search('སི')).rejects.toThrow(/at least 2 letters or digits/);
    });

    test('invisible joiners in a name do not matter', async () => {
        for (const query of ['فرودگاه بین\u200cالمللی آبادان', 'فرودگاه بینالمللی آبادان']) {
            expect(codes(await lib.searchByName(query))).toEqual(['ABD']);
        }
    });

    test('a local city name is reported as a city match', async () => {
        for (const query of ['Бишкек', '東京']) expect((await lib.search(query))[0].matchType).toBe('city');
    });

    test('every airport with local names is in the dataset', async () => {
        // Fails when a code is retired: run `npm run refresh:local-names`.
        const names: Record<string, string[]> = require('../src/local_names.data.json');
        const known = new Set(codes(await lib.findAirports({})));
        expect(Object.keys(names).filter(code => !known.has(code))).toEqual([]);
    });

    test('Latin letters are never treated as another script', () => {
        for (const text of ['Zürich', 'Tromsø', 'Līhuʻe', 'Łódź', 'São Paulo', 'O’Hare', 'JFK 1', 'ß', 'µ']) {
            expect(hasLocalScript(text)).toBe(false);
        }
        expect(normalizeLocal('Домоде́дово')).toBe(normalizeLocal('домодедово'));
        expect(normalizeLocal('カイロ')).toBe(normalizeLocal('ｶｲﾛ'));
    });

    test('every city code in the local city names has airports', async () => {
        const missing: string[] = [];
        for (const [name, cityCodes] of localCityCodes()) {
            const found = codes(await lib.getAirportsByCity(name));
            for (const code of cityCodes) {
                const expected = codes(await lib.getAirportsByCityCode(code));
                if (!(expected.length ? expected : [code]).every(c => found.includes(c))) missing.push(`${name} ${code}`);
            }
        }
        expect(missing).toEqual([]);
    });
});
