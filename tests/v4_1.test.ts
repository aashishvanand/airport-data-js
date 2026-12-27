import type { Airport, AirportSearchResult, AirportLocalTime } from '../types/index';

const lib = require('../lib/index.js');
const lite = require('../lib/lite.js');

const codesOf = (r: Airport[]) => r.map(a => a.iata || a.icao);

describe('Data fixes', () => {
    test('elevations and cities that are wrong in OurAirports are overridden', async () => {
        const at = async (iata: string) => (await lib.getAirportByIata(iata))[0];
        expect((await at('CQW')).elevation_ft).toBe(5730); // OurAirports has metres: 1747
        expect((await at('HTT')).elevation_ft).toBe(9662); // OurAirports has metres: 2945
        expect((await at('PZI')).elevation_ft).toBe(6483);
        expect((await at('CML')).elevation_ft).toBe(780); // OurAirports has metres: 241
        expect((await at('EYW')).elevation_ft).toBe(3);
        expect((await at('CXR')).city).toBe('Nha Trang');
        expect((await at('ENU')).city).toBe('Enugu');
    });

    test('Izmir finds both airports of its metro area', async () => {
        expect(codesOf(await lib.getAirportsByCity('Izmir')).sort()).toEqual(['ADB', 'IGL']);
        expect(codesOf(await lib.search('izmir'))).toEqual(expect.arrayContaining(['ADB', 'IGL']));
    });

    test('OGG is in Oceania like the other Hawaiian airports', async () => {
        const [ogg]: Airport[] = await lib.getAirportByIata('OGG');
        expect(ogg.continent).toBe('OC');
    });

    test('every Hawaiian airport is in Oceania (#195)', async () => {
        const hawaii: Airport[] = (await lib.findAirports({ country_code: 'US' })).filter((a: Airport) =>
            a.latitude > 18 && a.latitude < 29 && a.longitude > -179 && a.longitude < -154);
        expect(hawaii.length).toBeGreaterThan(20);
        expect(hawaii.filter(a => a.continent !== 'OC').map(a => a.iata || a.icao)).toEqual([]);
    });

    test('each country has one continent, except countries split by geography', async () => {
        const all: Airport[] = await lib.findAirports({});
        const byCountry = new Map<string, Set<string>>();
        for (const a of all) {
            if (a.latitude < -60) continue; // Antarctic stations are AN under their operator's country
            byCountry.set(a.country_code, (byCountry.get(a.country_code) ?? new Set()).add(a.continent));
        }
        const mixed = [...byCountry].filter(([, set]) => set.size > 1).map(([c]) => c).sort();
        expect(mixed).toEqual(['CO', 'EG', 'ES', 'RU', 'TR', 'US']);
    });

    test.each([
        ['HNL', 'OC'], ['OGG', 'OC'], ['JFK', 'NA'],
        ['SVO', 'EU'], ['KGD', 'EU'], ['OVB', 'AS'], ['VVO', 'AS'], ['DYR', 'AS'],
        ['IST', 'EU'], ['SAW', 'AS'], ['ESB', 'AS'],
        ['CAI', 'AF'], ['HRG', 'AF'], ['SSH', 'AS'],
        ['MAD', 'EU'], ['LPA', 'AF'], ['MLN', 'AF'],
        ['BOG', 'SA'], ['ADZ', 'NA'],
        ['RHO', 'EU'], ['NIC', 'AS'], ['QQK', 'EU'],
    ])('%s is in %s', async (iata, continent) => {
        const [airport]: Airport[] = await lib.getAirportByIata(iata);
        expect(airport.continent).toBe(continent);
    });

    test('US airports no longer carry data from airports that share their IATA code', async () => {
        const [qsi]: Airport[] = await lib.getAirportByIata('QSI'); // Moshi, Tanzania also uses QSI
        expect(qsi.continent).toBe('NA');
        expect(qsi.elevation_ft).toBe(236);
        expect(qsi.wikipedia).toBe('');
        const [qdy]: Airport[] = await lib.getAirportByIata('QDY');
        expect(qdy.airport).toBe('Ryan Field');
        expect(qdy.elevation_ft).toBe(2417);
    });

    test.each(['BYL', 'LNQ', 'SCA', 'LIJ'])('%s no longer uses an ICAO code from another country', async iata => {
        const [airport]: Airport[] = await lib.getAirportByIata(iata);
        expect(airport.icao).toBe('');
        expect(airport.flightaware_url).toBe('');
    });

    test('Icelandic airports are filed under Iceland', async () => {
        const [bisf]: Airport[] = await lib.getAirportByIcao('BISF');
        expect(bisf.country_code).toBe('IS');
        expect(bisf.continent).toBe('EU');
    });

    test('every airport has a valid IANA time zone', async () => {
        const all: Airport[] = await lib.findAirports({});
        const zones = new Set(all.map(a => a.time));
        for (const tz of zones) {
            expect(() => new Intl.DateTimeFormat('en-US', { timeZone: tz })).not.toThrow();
        }
        const [kkm]: Airport[] = await lib.getAirportByIata('KKM');
        expect(kkm.time).toBe('Asia/Bangkok');
    });

    test('McKinney National uses DTX with corrected coordinates', async () => {
        const [tki]: Airport[] = await lib.getAirportByIcao('KTKI');
        expect(tki.iata).toBe('DTX');
        expect(tki.longitude).toBeCloseTo(-96.59, 1);
        expect(tki.elevation_ft).toBe(585);
        expect(await lib.validateIataCode('QQT')).toBe(false);
    });

    test.each([
        ['FSH', 'WIMI', 'ID'],
        ['BZJ', 'ZSBO', 'CN'],
        ['DEJ', 'ZUDJ', 'CN'],
        ['DHH', 'ZWLK', 'CN'],
        ['BQR', 'WAFQ', 'ID'],
        ['LTH', 'VVLT', 'VN'],
        ['QHR', 'HAHM', 'ET'],
    ])('%s (%s) is present', async (iata, icao, country) => {
        const [airport]: Airport[] = await lib.getAirportByIata(iata);
        expect(airport.icao).toBe(icao);
        expect(airport.country_code).toBe(country);
    });

    test('East Hampton is one record with IATA HTO', async () => {
        const [hto]: Airport[] = await lib.getAirportByIata('HTO');
        expect(hto.icao).toBe('KJPX');
        expect(await lib.validateIataCode('JPX')).toBe(false);
        expect(await lib.validateIcaoCode('KHTO')).toBe(false);
    });

    test('Wodgina: GYB is the new airport, the old strip is closed', async () => {
        const [gyb]: Airport[] = await lib.getAirportByIata('GYB');
        expect(gyb.icao).toBe('YWGA');
        const [old]: Airport[] = await lib.getAirportByIcao('YWDC');
        expect(old.type).toBe('closed');
        expect(await lib.validateIataCode('QBW')).toBe(false);
    });

    test('Fuyong ferry port no longer borrows a US ICAO code', async () => {
        const [fyg]: Airport[] = await lib.getAirportByIata('FYG');
        expect(fyg.icao).toBe('');
    });

    test('iata and icao are always strings', async () => {
        const all: Airport[] = await lib.findAirports({});
        expect(all.every(a => typeof a.iata === 'string' && typeof a.icao === 'string')).toBe(true);
    });
});

describe('City fields and lookups', () => {
    test('records carry city and city_code', async () => {
        const [jfk]: Airport[] = await lib.getAirportByIata('JFK');
        expect(jfk.city).toBe('New York');
        expect(jfk.city_code).toBe('NYC');
    });

    test('getAirportsByCity is case/accent-insensitive and puts major airports first', async () => {
        const london: Airport[] = await lib.getAirportsByCity('london');
        expect(london[0].iata).toBe('LHR');
        const sp1: Airport[] = await lib.getAirportsByCity('São Paulo');
        const sp2: Airport[] = await lib.getAirportsByCity('sao paulo');
        expect(sp1.map(a => a.iata)).toEqual(sp2.map(a => a.iata));
        expect(sp1.some(a => a.iata === 'GRU')).toBe(true);
    });

    test('getAirportsByCity matches the base city of qualified municipalities', async () => {
        const paris: Airport[] = await lib.getAirportsByCity('Paris');
        expect(paris.map(a => a.iata)).toEqual(expect.arrayContaining(['CDG', 'ORY']));
    });

    test('getAirportsByCity validates input', async () => {
        await expect(lib.getAirportsByCity('')).rejects.toThrow();
        expect(await lib.getAirportsByCity('Nowhereville Zzz')).toEqual([]);
    });

    test('getAirportsByCityCode returns metro airports', async () => {
        const nyc: Airport[] = await lib.getAirportsByCityCode('NYC');
        expect(nyc.map(a => a.iata)).toEqual(expect.arrayContaining(['JFK', 'LGA', 'EWR']));
        const lon: Airport[] = await lib.getAirportsByCityCode('LON');
        expect(lon[0].iata).toBe('LHR');
        expect((await lib.getAirportsByCityCode('nyc')).length).toBeGreaterThan(1);
        await expect(lib.getAirportsByCityCode('ny1')).rejects.toThrow(/city code/);
    });

    test('findAirports accepts city filters', async () => {
        const result: Airport[] = await lib.findAirports({ city_code: 'NYC', type: 'large_airport' });
        expect(result.map(a => a.iata).sort()).toEqual(['EWR', 'JFK', 'LGA']);
    });
});

describe('search', () => {
    const codes = (r: AirportSearchResult[]) => r.map(a => a.iata);

    test('exact IATA and ICAO rank first', async () => {
        expect((await lib.search('SIN'))[0].iata).toBe('SIN');
        const [egll]: AirportSearchResult[] = await lib.search('egll');
        expect(egll.iata).toBe('LHR');
        expect(egll.matchType).toBe('icao');
    });

    test('city queries return the metro airports, not just name matches', async () => {
        const ny: AirportSearchResult[] = await lib.search('New York');
        expect(codes(ny).slice(0, 3).sort()).toEqual(['EWR', 'JFK', 'LGA']);
        const tokyo: AirportSearchResult[] = await lib.search('tokyo');
        expect(codes(tokyo).slice(0, 2).sort()).toEqual(['HND', 'NRT']);
    });

    test('metro codes expand to all airports', async () => {
        const lon: AirportSearchResult[] = await lib.search('LON');
        expect(codes(lon).slice(0, 5)).toEqual(expect.arrayContaining(['LHR', 'LGW', 'STN', 'LTN', 'LCY']));
    });

    test('accent-insensitive and typo-tolerant', async () => {
        expect((await lib.search('Zürich'))[0].iata).toBe('ZRH');
        expect((await lib.search('zurich'))[0].iata).toBe('ZRH');
        const typo: AirportSearchResult[] = await lib.search('frankfrut');
        expect(typo[0].iata).toBe('FRA');
        expect(typo[0].matchType).toBe('fuzzy');
        expect(await lib.search('frankfrut', { fuzzy: false })).toEqual([]);
    });

    test('typo-tolerant across multi-word names', async () => {
        const jfk: AirportSearchResult[] = await lib.search('John F Kenedy');
        expect(jfk[0].iata).toBe('JFK');
        expect(jfk[0].matchType).toBe('fuzzy');
        expect(jfk[0].score).toBe(929.51);
        expect((await lib.search('Charles de Gaule'))[0].iata).toBe('CDG');
        expect((await lib.search('heathrow airprt'))[0].iata).toBe('LHR');
        // Two typos in a 19-letter query: each word within its budget, total within 2.
        expect((await lib.search('Kenedy Internatonal'))[0].score).toBe(729.51);
        // Every word must match: an unrelated word rules the airport out.
        expect((await lib.search('Kenedy zzzzzz')).map((a: Airport) => a.iata)).not.toContain('JFK');
        expect(await lib.search('John F Kenedy', { fuzzy: false })).toEqual([]);
        // A name match closer than the city match decides the score: "sa josee" is
        // 2 edits from the city "San Jose" but 1 from the name words "San" + "Jose".
        expect((await lib.search('sa josee'))[0].iata).toBe('SJC');
        expect((await lib.search('kenedy john'))[0].iata).toBe('JFK');
    });

    test('each query word needs its own name word', async () => {
        // JFK's name has one "john": a second one must not reuse it, typo or not.
        expect(codes(await lib.search('john john kenedy', { limit: 50 }))).not.toContain('JFK');
        expect(codes(await lib.search('john john kennedy', { limit: 50 }))).not.toContain('JFK');
        expect((await lib.search('john kennedy'))[0].iata).toBe('JFK');
    });

    test('former and alternative city names', async () => {
        expect((await lib.search('bangalore'))[0].iata).toBe('BLR');
        expect((await lib.search('bombay'))[0].iata).toBe('BOM');
        expect(codes(await lib.search('peking', { limit: 2 })).sort()).toEqual(['PEK', 'PKX']);
        expect((await lib.search('athens'))[0].iata).toBe('ATH');
        const roma: Airport[] = await lib.getAirportsByCity('Roma');
        expect(roma.map(a => a.iata)).toEqual(expect.arrayContaining(['FCO', 'CIA']));
    });

    test('options filter and limit results', async () => {
        const r: AirportSearchResult[] = await lib.search('paris', { scheduledOnly: true, country_code: 'FR', limit: 2 });
        expect(r).toHaveLength(2);
        expect(codes(r).sort()).toEqual(['CDG', 'ORY']);
        const large: AirportSearchResult[] = await lib.search('london', { types: ['large_airport'] });
        expect(large.every(a => a.type === 'large_airport')).toBe(true);
        // Validation accepts padded types, so the filter must too.
        expect(codes(await lib.search('london', { types: [' LARGE_AIRPORT '] }))).toEqual(codes(large));
    });

    test('results are sorted by score', async () => {
        const r: AirportSearchResult[] = await lib.search('london', { limit: 20 });
        for (let i = 1; i < r.length; i++) expect(r[i - 1].score).toBeGreaterThanOrEqual(r[i].score);
    });

    test('validates input', async () => {
        await expect(lib.search('a')).rejects.toThrow();
        await expect(lib.search('x'.repeat(101))).rejects.toThrow();
        await expect(lib.search('london', { limit: 0 })).rejects.toThrow();
    });

    test('searchByName is accent-insensitive', async () => {
        const r: Airport[] = await lib.searchByName('Zurich');
        expect(r.some(a => a.iata === 'ZRH')).toBe(true);
    });

    test('autocomplete ranks by city and importance', async () => {
        const r: Airport[] = await lib.getAutocompleteSuggestions('new york');
        expect(r.slice(0, 3).map(a => a.iata).sort()).toEqual(['EWR', 'JFK', 'LGA']);
        expect(r.length).toBeLessThanOrEqual(10);
        expect(await lib.getAutocompleteSuggestions('a')).toEqual([]);
    });
});

describe('Time zone helpers', () => {
    test('getUtcOffset follows DST', async () => {
        expect(await lib.getUtcOffset('JFK', '2026-07-01T12:00:00Z')).toBe(-4);
        expect(await lib.getUtcOffset('JFK', '2026-12-01T12:00:00Z')).toBe(-5);
        expect(await lib.getUtcOffset('KJFK', new Date('2026-12-01T12:00:00Z'))).toBe(-5);
        expect(await lib.getUtcOffset('DEL', Date.UTC(2026, 0, 1))).toBe(5.5);
        expect(await lib.getUtcOffset('KTM')).toBe(5.75);
        expect(await lib.getUtcOffset('ZZZ')).toBeNull();
    });

    test('getUtcOffset handles the southern hemisphere', async () => {
        expect(await lib.getUtcOffset('SYD', '2026-01-15T00:00:00Z')).toBe(11);
        expect(await lib.getUtcOffset('SYD', '2026-07-15T00:00:00Z')).toBe(10);
    });

    test('getLocalTime returns wall-clock time and DST flag', async () => {
        const t: AirportLocalTime = await lib.getLocalTime('LHR', '2026-07-01T12:00:00Z');
        expect(t).toEqual({
            timeZone: 'Europe/London',
            iso: '2026-07-01T13:00:00+01:00',
            date: '2026-07-01',
            time: '13:00:00',
            utcOffset: 1,
            utcOffsetString: '+01:00',
            isDst: true,
        });
        const winter: AirportLocalTime = await lib.getLocalTime('LHR', '2026-12-01T12:00:00Z');
        expect(winter.isDst).toBe(false);
        expect(winter.utcOffsetString).toBe('+00:00');
        const syd: AirportLocalTime = await lib.getLocalTime('SYD', '2026-01-15T00:00:00Z');
        expect(syd.isDst).toBe(true);
        const nfld: AirportLocalTime = await lib.getLocalTime('YYT', '2026-01-15T12:00:00Z');
        expect(nfld.utcOffsetString).toBe('-03:30');
        expect(await lib.getLocalTime('ZZZ')).toBeNull();
    });

    test('getLocalTime crosses the date line correctly', async () => {
        const t: AirportLocalTime = await lib.getLocalTime('AKL', '2026-11-10T20:00:00Z');
        expect(t.date).toBe('2026-11-11');
    });

    test('formatAirportTime uses Intl formatting in the airport zone', async () => {
        // ICU may put a narrow no-break space before AM/PM; normalize whitespace.
        const nrt: string = await lib.formatAirportTime('NRT', { date: '2026-11-10T00:00:00Z' });
        expect(nrt.replace(/\s/g, ' ')).toBe('Nov 10, 2026, 9:00 AM');
        expect(await lib.formatAirportTime('CDG', { locale: 'fr-FR', timeStyle: 'short', date: '2026-11-10T13:05:00Z' })).toBe('14:05');
        expect(await lib.formatAirportTime('ZZZ')).toBeNull();
    });

    test('rejects invalid dates', async () => {
        await expect(lib.getUtcOffset('JFK', 'not a date')).rejects.toThrow('Invalid date');
    });

    test('the static utc field is mismatched for DST zones, which is why the helpers exist', async () => {
        const [jfk]: Airport[] = await lib.getAirportByIata('JFK');
        expect(jfk.utc).toBe(-4);
        expect(await lib.getUtcOffset('JFK', '2026-11-10T12:00:00Z')).toBe(-5);
    });
});

describe('convertAirportTime (#262)', () => {
    test('shows one instant at both airports', async () => {
        const t = await lib.convertAirportTime('JFK', 'LHR', '2026-07-01T09:00:00-04:00');
        expect(t.from).toEqual(await lib.getLocalTime('JFK', '2026-07-01T13:00:00Z'));
        expect(t.to).toEqual(await lib.getLocalTime('LHR', '2026-07-01T13:00:00Z'));
        expect([t.from.time, t.to.time, t.differenceHours]).toEqual(['09:00:00', '14:00:00', 5]);
    });

    test('the difference follows daylight saving time on each side', async () => {
        // The US changes on 8 March 2026, the UK on 29 March.
        const diff = async (date: string) => (await lib.convertAirportTime('JFK', 'LHR', date)).differenceHours;
        expect([await diff('2026-03-01T12:00:00Z'), await diff('2026-03-15T12:00:00Z'), await diff('2026-04-01T12:00:00Z')]).toEqual([5, 4, 5]);
    });

    test('handles half-hour zones, negative differences and the date line', async () => {
        expect((await lib.convertAirportTime('DEL', 'LHR', '2026-01-10T12:00:00Z')).differenceHours).toBe(-5.5);
        const t = await lib.convertAirportTime('AKL', 'HNL', '2026-01-10T12:00:00Z');
        expect([t.from.date, t.to.date, t.differenceHours]).toEqual(['2026-01-11', '2026-01-10', -23]);
    });

    test('accepts ICAO codes and defaults to one shared "now"', async () => {
        const t = await lib.convertAirportTime('kjfk', 'JFK');
        expect(t.from).toEqual(t.to);
        expect(t.differenceHours).toBe(0);
    });

    test('unknown airports give null, invalid dates throw', async () => {
        expect(await lib.convertAirportTime('JFK', 'ZZZ', '2026-01-10T12:00:00Z')).toBeNull();
        expect(await lib.convertAirportTime('ZZZ', 'JFK', '2026-01-10T12:00:00Z')).toBeNull();
        await expect(lib.convertAirportTime('JFK', 'LHR', 'soon')).rejects.toThrow(/Invalid date/);
    });

    test('is available through executeTool', async () => {
        const args = { fromCode: 'JFK', toCode: 'LHR', date: '2026-07-01T13:00:00Z' };
        expect(await lib.executeTool('convertAirportTime', args)).toEqual(await lib.convertAirportTime('JFK', 'LHR', args.date));
    });
});

describe('lite entry point', () => {
    test('exposes the same API', () => {
        const fullKeys = Object.keys(lib).sort();
        expect(Object.keys(lite).sort()).toEqual(fullKeys);
    });

    test('only includes airports with an IATA code and no URL fields', async () => {
        const all: Airport[] = await lite.findAirports({});
        expect(all.length).toBeGreaterThan(10000);
        expect(all.every(a => a.iata)).toBe(true);
        const [lhr]: Airport[] = await lite.getAirportByIata('LHR');
        expect(lhr.city).toBe('London');
        expect(lhr.wikipedia).toBeUndefined();
        expect(lhr.flightradar24_url).toBeUndefined();
    });

    test('search and time helpers work', async () => {
        const ny: AirportSearchResult[] = await lite.search('new york');
        expect(ny[0].iata).toBe('JFK');
        expect(await lite.getUtcOffset('JFK', '2026-12-01T12:00:00Z')).toBe(-5);
    });
});

describe('ESM entry points', () => {
    test('index.mjs, lite.mjs and tools.mjs import and match the CJS API', async () => {
        // The .mjs bundles have no declaration files of their own.
        // @ts-expect-error - untyped built ESM bundle
        const esm = await import('../lib/index.mjs');
        // @ts-expect-error - untyped built ESM bundle
        const esmLite = await import('../lib/lite.mjs');
        // @ts-expect-error - untyped built ESM bundle
        const esmTools = await import('../lib/tools.mjs');
        expect(Object.keys(esm).filter(k => k !== 'default').sort()).toEqual(Object.keys(lib).sort());
        expect((await esm.getAirportByIata('LHR'))[0].city).toBe('London');
        expect((await esmLite.search('LHR'))[0].iata).toBe('LHR');
        expect(Array.isArray(esmTools.airportTools)).toBe(true);
    });
});

describe('Shared rows across builds (#250)', () => {
    // A child process, so the module caches and globals start empty.
    const run = (body: string): string => {
        const { execFileSync } = require('node:child_process');
        return execFileSync(process.execPath, ['--input-type=module', '-e', `
            import { createRequire } from 'node:module';
            const require = createRequire(process.cwd() + '/');
            let parses = 0;
            const parse = JSON.parse;
            JSON.parse = (text, ...rest) => { if (text.length > 1e6) parses++; return parse(text, ...rest); };
            const cjs = require('./lib/index.js');
            const esm = await import(process.cwd() + '/lib/index.mjs');
            ${body}
        `], { encoding: 'utf8' }).trim();
    };

    test('CJS and ESM decompress the data once', () => {
        expect(run(`
            await cjs.getAirportByIata('LHR');
            const before = esm.isDataLoaded();
            const [lhr] = await esm.getAirportByIata('LHR');
            console.log(parses, before, esm.isDataLoaded(), lhr.city);
        `)).toBe('1 false true London');
    });

    test('results are copies, so one build cannot change what the other returns', () => {
        expect(run(`
            const [lhr] = await cjs.getAirportByIata('LHR');
            lhr.city = 'Changed';
            console.log((await esm.getAirportByIata('LHR'))[0].city);
        `)).toBe('London');
    });

    test('full and lite datasets stay separate', () => {
        expect(run(`
            const lite = require('./lib/lite.js');
            const [full, small] = [await cjs.getAirportCount(), await lite.getAirportCount()];
            const [a] = await cjs.getAirportByIata('LHR');
            const [b] = await lite.getAirportByIata('LHR');
            console.log(parses, full > small, Boolean(a.wikipedia), b.wikipedia);
        `)).toBe('2 true true undefined');
    });
});

describe('Review fixes', () => {
    test('findNearbyAirports finds airports across the pole', async () => {
        // YLT (82.5, -62.3) is ~1388 km from (85, 117.72), on the other side of the North Pole
        const airports: Airport[] = await lib.findNearbyAirports(85, 117.72, 1450);
        expect(airports.some(a => a.iata === 'YLT')).toBe(true);
    });

    test('inherited object keys are not treated as city aliases', async () => {
        expect(await lib.search('constructor')).toEqual([]);
        expect(await lib.getAutocompleteSuggestions('constructor')).toEqual([]);
        expect(await lib.getAirportsByCity('constructor')).toEqual([]);
    });

    test('autocomplete matches ICAO prefixes', async () => {
        const suggestions: Airport[] = await lib.getAutocompleteSuggestions('EGL');
        expect(suggestions.some(a => a.icao === 'EGLL')).toBe(true);
    });

    test('search tool declares limit as an integer', () => {
        const { airportTools } = require('../lib/tools.js');
        const tool = airportTools.find((t: { name: string }) => t.name === 'search');
        expect(tool.parameters.properties.limit.type).toBe('integer');
    });

    test('JPN (Pentagon) is in the Washington DC metro area', async () => {
        const was: Airport[] = await lib.getAirportsByCityCode('WAS');
        expect(was.some(a => a.iata === 'JPN')).toBe(true);
    });

    test('ANM (Antsirabato) serves Antalaha', async () => {
        const [anm]: Airport[] = await lib.getAirportByIata('ANM');
        expect(anm.city).toBe('Antalaha');
    });
});

describe('Dataset URL fields', () => {
    test('every website and wikipedia value is empty or an http(s) URL', async () => {
        const all: Airport[] = await lib.findAirports({});
        const bad = all
            .flatMap(a => [['website', a.website], ['wikipedia', a.wikipedia]] as const)
            .filter(([, url]) => url && !/^https?:\/\/\S+$/i.test(url));
        expect(bad).toEqual([]);
    });
});

describe('Input validation and edge cases', () => {
    test('findAirports rejects non-finite numbers', async () => {
        await expect(lib.findAirports({ min_runway_ft: NaN })).rejects.toThrow(/finite number/);
        await expect(lib.findAirports({ latitude: Infinity })).rejects.toThrow(/finite number/);
        await expect(lib.findAirports({ elevation_ft: '100' })).rejects.toThrow(/finite number or null/);
    });

    test('findAirports accepts lowercase codes and boolean scheduled_service', async () => {
        const lower: Airport[] = await lib.findAirports({ country_code: 'us' });
        const upper: Airport[] = await lib.findAirports({ country_code: 'US' });
        expect(lower.length).toBe(upper.length);
        expect(lower.length).toBeGreaterThan(0);

        const viaBoolean: Airport[] = await lib.findAirports({ scheduled_service: true });
        const viaHas: Airport[] = await lib.findAirports({ has_scheduled_service: true });
        expect(viaBoolean.length).toBe(viaHas.length);
        expect(viaBoolean.length).toBeGreaterThan(0);
    });

    test('findAirports skips undefined values and rejects null', async () => {
        const all: Airport[] = await lib.findAirports({});
        expect((await lib.findAirports({ country_code: undefined })).length).toBe(all.length);
        await expect(lib.findAirports(null)).rejects.toThrow(/Invalid filters/);
    });

    test('search validates its options', async () => {
        await expect(lib.search('london', { types: 'large_airport' })).rejects.toThrow(/types/);
        await expect(lib.search('london', null)).rejects.toThrow(/Invalid options/);
        const lower: AirportSearchResult[] = await lib.search('paris', { country_code: 'fr' });
        expect(lower.length).toBeGreaterThan(0);
        expect(lower.every(a => a.country_code === 'FR')).toBe(true);
    });

    test('queries are validated after normalization', async () => {
        await expect(lib.search('a!')).rejects.toThrow(/at least 2/);
        await expect(lib.searchByName('a!')).rejects.toThrow(/at least 2/);
    });

    test('time helpers handle ancient and unsupported years', async () => {
        await expect(lib.getLocalTime('JFK', null)).rejects.toThrow(/null is not a date/);
        // Years 1-99 used to be mapped to 1900-1999 by Date.UTC; they now use the real year.
        const ancient: number = await lib.getUtcOffset('JFK', '0050-01-01T00:00:00Z');
        expect(Number.isFinite(ancient)).toBe(true);
        expect(Math.abs(ancient)).toBeLessThanOrEqual(14);
        await expect(lib.getUtcOffset('JFK', '0000-01-01T00:00:00Z')).rejects.toThrow(/before year 1/);
    });

    test('formatAirportTime wraps invalid Intl options', async () => {
        await expect(lib.formatAirportTime('JFK', { locale: 'en_US' })).rejects.toThrow(/Invalid date\/time format options/);
        await expect(lib.formatAirportTime('JFK', { dateStyle: 'short', year: 'numeric' })).rejects.toThrow(/Invalid date\/time format options/);
    });

    test('getLargestAirportsByContinent requires an integer limit', async () => {
        await expect(lib.getLargestAirportsByContinent('EU', 2.5)).rejects.toThrow(/integer/);
    });

    test('normalizes letters NFD does not decompose', async () => {
        const byName: Airport[] = await lib.searchByName('Tromsø');
        expect(byName.some(a => a.iata === 'TOS')).toBe(true);
        expect((await lib.search('Tromsø'))[0].iata).toBe('TOS');
    });

    test('time zones use current names, and merged zones keep their own', async () => {
        const all: Airport[] = await lib.findAirports({});
        // Retired spellings of the same location (tzdb 'backward') are renamed in the data...
        expect(all.filter(a => a.time === 'America/Godthab' || a.time === 'Europe/Kiev')).toEqual([]);
        expect((await lib.getLocalTime('GOH', '2026-07-01T12:00:00Z')).iso).toBe('2026-07-01T11:00:00-01:00');
        expect((await lib.getLocalTime('KBP', '2026-07-01T12:00:00Z')).timeZone).toBe('Europe/Kyiv');
        // ...but a zone IANA merged into another is still the airport's own zone.
        const yzf: AirportLocalTime = await lib.getLocalTime('YZF', '2026-01-15T12:00:00Z');
        expect(yzf.timeZone).toBe('America/Yellowknife');
        expect(yzf.utcOffset).toBe(-7);
        expect((await lib.getAirportByIata('YQT'))[0].time).toBe('America/Thunder_Bay');
        expect(codesOf(await lib.getAirportsByTimezone('America/Yellowknife'))).toContain('YZF');
    });

    test('getAirportsByTimezone accepts retired spellings', async () => {
        const kyiv = codesOf(await lib.getAirportsByTimezone('Europe/Kyiv'));
        expect(kyiv).toContain('KBP');
        expect(codesOf(await lib.getAirportsByTimezone('Europe/Kiev'))).toEqual(kyiv);
        expect(codesOf(await lib.getAirportsByTimezone(' Europe/Kiev '))).toEqual(kyiv);
        const nuuk = codesOf(await lib.getAirportsByTimezone('America/Nuuk'));
        expect(nuuk).toContain('GOH');
        expect(codesOf(await lib.getAirportsByTimezone('America/Godthab'))).toEqual(nuuk);
        // findAirports uses the same index and key.
        expect(codesOf(await lib.findAirports({ time: 'Europe/Kiev' }))).toEqual(kyiv);
        await expect(lib.getAirportsByTimezone('   ')).rejects.toThrow('Timezone cannot be empty.');
    });

    test('a permanent offset change is not DST', async () => {
        const dst = async (code: string, at: string) => (await lib.getLocalTime(code, at)).isDst;
        // Moscow: summer time until 2010, permanent UTC+4 from March 2011, UTC+3 from October 2014.
        expect(await dst('SVO', '2010-07-01T12:00:00Z')).toBe(true);
        expect(await dst('SVO', '2011-06-01T12:00:00Z')).toBe(false);
        expect(await dst('SVO', '2014-12-01T12:00:00Z')).toBe(false);
        // Turkey: summer time in July 2016, made permanent in September 2016.
        expect(await dst('IST', '2016-07-01T12:00:00Z')).toBe(true);
        expect(await dst('IST', '2016-11-01T12:00:00Z')).toBe(false);
        // Seasonal zones are unchanged, in both hemispheres.
        expect(await dst('DUB', '2026-07-01T12:00:00Z')).toBe(true);
        expect(await dst('DUB', '2026-01-15T12:00:00Z')).toBe(false);
        expect(await dst('SYD', '2026-01-15T12:00:00Z')).toBe(true);
        expect(await dst('SYD', '2026-07-01T12:00:00Z')).toBe(false);
    });

    test('Morocco is marked as DST during the Ramadan shift', async () => {
        // 2025: tzdb 2026f moves Morocco to UTC+0 for good from October 2026, which makes
        // the 2026 Ramadan offset the coming standard on newer runtimes.
        const ramadan: AirportLocalTime = await lib.getLocalTime('CMN', '2025-03-15T12:00:00Z');
        expect(ramadan.utcOffset).toBe(0);
        expect(ramadan.isDst).toBe(true);
        const winter: AirportLocalTime = await lib.getLocalTime('CMN', '2025-01-15T12:00:00Z');
        expect(winter.isDst).toBe(false);
        // 2026's shift is DST too, even where tzdb 2026f makes UTC+0 permanent from
        // October: Morocco goes back to UTC+1 after Ramadan first. After October, UTC+0
        // (or UTC+1 on older tz data) is the standard.
        expect((await lib.getLocalTime('CMN', '2026-03-15T12:00:00Z')).isDst).toBe(true);
        expect((await lib.getLocalTime('CMN', '2026-12-01T12:00:00Z')).isDst).toBe(false);
    });

    test('isDst handles years where standard offset changes partway through (#240)', async () => {
        const dst = async (code: string, at: string) => (await lib.getLocalTime(code, at)).isDst;
        // Almaty: UTC+6 standard until 2024-03-01, then permanent UTC+5.
        expect(await dst('ALA', '2024-01-15T12:00:00Z')).toBe(false);
        expect(await dst('ALA', '2024-02-29T18:59:59Z')).toBe(false);
        expect(await dst('ALA', '2024-02-29T19:00:00Z')).toBe(false);
        expect(await dst('ALA', '2024-07-01T12:00:00Z')).toBe(false);
        // Juba: UTC+3 standard until 2021-02-01, then permanent UTC+2.
        expect(await dst('JUB', '2021-01-15T12:00:00Z')).toBe(false);
        expect(await dst('JUB', '2021-02-15T12:00:00Z')).toBe(false);
        expect(await dst('JUB', '2021-07-01T12:00:00Z')).toBe(false);
        // São Tomé: UTC+0 in 2017, UTC+1 for all of 2018 (starting 01:00Z Jan 1), UTC+0 from 2019.
        expect(await dst('TMS', '2018-01-01T00:30:00Z')).toBe(false);
        expect(await dst('TMS', '2018-01-15T12:00:00Z')).toBe(false);
        expect(await dst('TMS', '2018-07-01T12:00:00Z')).toBe(false);
        expect(await dst('TMS', '2019-01-15T12:00:00Z')).toBe(false);
        // Grand Turk: AST (-4, standard) until 2018-03-11T07:00Z, EDT (-4, DST) in summer, EST (-5, standard) from Nov 4.
        expect(await dst('GDT', '2018-01-15T12:00:00Z')).toBe(false);
        expect(await dst('GDT', '2018-03-11T06:59:59Z')).toBe(false);
        expect(await dst('GDT', '2018-03-11T07:00:00Z')).toBe(true);
        expect(await dst('GDT', '2018-07-01T12:00:00Z')).toBe(true);
        expect(await dst('GDT', '2018-11-04T05:59:59Z')).toBe(true);
        expect(await dst('GDT', '2018-11-04T06:00:00Z')).toBe(false);
        expect(await dst('GDT', '2018-11-15T12:00:00Z')).toBe(false);
        // Punta Arenas: permanent UTC-3 since December 2016, which Intl still calls "Chile Summer Time".
        expect(await dst('DPB', '2020-01-15T12:00:00Z')).toBe(false);
        expect(await dst('DPB', '2020-07-15T12:00:00Z')).toBe(false);
        // Famagusta: UTC+3 from September 2016 to October 2017 was standard time.
        expect(await dst('ECN', '2016-12-03T12:00:00Z')).toBe(false);
    });

    test('Dutch rail/bus stations no longer carry foreign ICAO codes or elevations (#270)', async () => {
        const codes = ['QAR', 'QNQ', 'QPT', 'QYC', 'QYE', 'QYH', 'QYI', 'QYL', 'QYM', 'QYP', 'QYT', 'QYV', 'QYZ'];
        for (const code of codes) {
            const [record] = await lib.getAirportByIata(code);
            expect(record.country_code).toBe('NL');
            expect(record.icao).toBe('');
            expect(record.elevation_ft).toBeNull();
            expect(record.radarbox_url).toBe('');
            expect(record.flightaware_url).toBe('');
        }
        await expect(lib.getAirportByIcao('LSZL')).rejects.toThrow('No data found for ICAO code: LSZL');
        const nlStats = await lib.getAirportStatsByCountry('NL');
        expect(nlStats.averageElevation).toBeLessThan(200);
    });

    test('getAirportByFaaCode and getAirportByAnyCode resolve IATA, ICAO, and FAA codes (#258)', async () => {
        const [ate] = await lib.getAirportByFaaCode(' 80f ');
        expect(ate.iata).toBe('ATE');
        expect(ate.faa_code).toBe('80F');
        await expect(lib.getAirportByFaaCode('BAD1')).rejects.toThrow('Invalid FAA code format');
        await expect(lib.getAirportByFaaCode('ZZ9')).rejects.toThrow('No data found for FAA code: ZZ9');

        expect((await lib.getAirportByAnyCode('lhr'))[0].icao).toBe('EGLL');
        expect((await lib.getAirportByAnyCode(' egll '))[0].iata).toBe('LHR');
        expect((await lib.getAirportByAnyCode('80F'))[0].iata).toBe('ATE');
        await expect(lib.getAirportByAnyCode('AB')).rejects.toThrow('Invalid airport code format');
        await expect(lib.getAirportByAnyCode('QQ99')).rejects.toThrow('No data found for airport code: QQ99');

        const viaToolFaa = await lib.executeTool('getAirportByFaaCode', { faaCode: '80f' });
        expect(viaToolFaa[0].iata).toBe('ATE');
        const viaToolAny = await lib.executeTool('getAirportByAnyCode', { code: '80f' });
        expect(viaToolAny[0].iata).toBe('ATE');
    });

    test('getDatasetInfo exposes metadata, hash, versions, and counts (#257)', async () => {
        const info = await lib.getDatasetInfo();
        const total = await lib.getAirportCount();
        expect(info.variant).toBe('full');
        expect(info.schemaVersion).toBe(1);
        expect(info.sha256).toMatch(/^[0-9a-f]{64}$/);
        expect(Number.isNaN(Date.parse(info.generatedAt))).toBe(false);
        expect(info.sources.length).toBeGreaterThanOrEqual(2);
        expect(info.tzDataVersion).toBeTruthy();
        expect(info.counts.total).toBe(total);
        expect(info.counts.withIata).toBeGreaterThan(0);
        expect(info.counts.withIcao).toBeGreaterThan(0);
        expect(info.counts.withFaaCode).toBeGreaterThan(0);
        // Returned sources array is a fresh copy.
        info.sources.push('mutated');
        expect((await lib.getDatasetInfo()).sources).not.toContain('mutated');

        const lite = require('../lib/lite.js');
        const liteInfo = await lite.getDatasetInfo();
        expect(liteInfo.variant).toBe('lite');
        expect(liteInfo.counts.total).toBeLessThan(info.counts.total);
        expect(liteInfo.counts.withIata).toBe(liteInfo.counts.total);
    });

    test('findNearestAirports combines radiusKm, limit, and filters (#260)', async () => {
        const defaultResults = await lib.findNearestAirports(51.47, -0.45);
        expect(defaultResults).toHaveLength(10);
        expect(defaultResults[0].iata).toBe('LHR');
        for (let i = 1; i < defaultResults.length; i++) {
            expect(defaultResults[i].distance).toBeGreaterThanOrEqual(defaultResults[i - 1].distance);
        }

        const filtered = await lib.findNearestAirports(51.5074, -0.1278, {
            radiusKm: 150,
            limit: 3,
            type: 'large_airport',
            has_scheduled_service: true,
        });
        expect(filtered.length).toBeGreaterThan(0);
        expect(filtered.length).toBeLessThanOrEqual(3);
        expect(filtered.every((a: { type: string; distance: number }) => a.type === 'large_airport' && a.distance <= 150)).toBe(true);

        const withinRadius = await lib.findNearestAirports(51.47, -0.45, { radiusKm: 5 });
        expect(withinRadius.length).toBeGreaterThan(0);
        expect(withinRadius.every((a: { distance: number }) => a.distance <= 5)).toBe(true);

        // Input validation
        // Opposite side of the globe, where rounding used to give a NaN distance.
        expect(await lib.findNearestAirports(-5.5, 125.91666699999999, { iata: 'ABN', radiusKm: 100 })).toEqual([]);
        const [antipode] = await lib.findNearestAirports(-5.5, 125.91666699999999, { iata: 'ABN' });
        expect(antipode.distance).toBeCloseTo(20015, 0);

        await expect(lib.findNearestAirports(91, 0)).rejects.toThrow('Invalid latitude');
        await expect(lib.findNearestAirports(0, 181)).rejects.toThrow('Invalid longitude');
        await expect(lib.findNearestAirports(0, 0, null)).rejects.toThrow('Invalid options');
        await expect(lib.findNearestAirports(0, 0, [])).rejects.toThrow('Invalid options');
        await expect(lib.findNearestAirports(0, 0, { radiusKm: 0 })).rejects.toThrow('Invalid radiusKm');
        await expect(lib.findNearestAirports(0, 0, { limit: 1.5 })).rejects.toThrow('Invalid limit');
    });

    test('isDst ignores a summer zone name when the offset is constant all year', async () => {
        // Newer ICU versions call Punta Arenas "Chile Summer Time" all year; force that name on every Node version.
        const original = Intl.DateTimeFormat.prototype.formatToParts;
        const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts').mockImplementation(function (this: Intl.DateTimeFormat, date) {
            return original.call(this, date).map(part => (part.type === 'timeZoneName' ? { ...part, value: 'Chile Summer Time' } : part));
        });
        try {
            expect((await lib.getLocalTime('DPB', '2020-07-15T12:00:00Z')).isDst).toBe(false);
            expect(spy.mock.results.some(r => r.value.some((part: { value: string }) => part.value === 'Chile Summer Time'))).toBe(true);
        } finally {
            spy.mockRestore();
        }
    });

    test('code lookups accept lowercase and padded input', async () => {
        expect((await lib.getAirportByIata('lhr'))[0].icao).toBe('EGLL');
        expect((await lib.getAirportByIata(' LHR '))[0].iata).toBe('LHR');
        expect((await lib.getAirportByIcao(' egll '))[0].iata).toBe('LHR');
        expect((await lib.getAirportByCountryCode('gb')).length).toBeGreaterThan(100);
        expect((await lib.getAirportByContinent('eu')).length).toBeGreaterThan(100);
        expect((await lib.getAirportsByCityCode('lon')).length).toBeGreaterThan(1);
        expect(await lib.validateIataCode('lhr')).toBe(true);
        expect(await lib.validateIcaoCode('egll')).toBe(true);
        expect((await lib.getAirportStatsByCountry('gb')).total).toBeGreaterThan(100);
        expect((await lib.getAirportStatsByContinent('eu')).total).toBeGreaterThan(100);
        expect((await lib.getLargestAirportsByContinent('eu', 1))[0].continent).toBe('EU');
        expect(await lib.calculateDistance('lhr', 'jfk')).toBeCloseTo(5541, -2);
        expect((await lib.getMultipleAirports(['lhr', 'EGLL']))[0]!.iata).toBe('LHR');
        expect((await lib.getAirportLinks('lhr'))!.website).toContain('heathrow');
        expect(await lib.getUtcOffset('jfk', '2026-01-15T12:00:00Z')).toBe(-5);
        expect((await lib.findNearestAirport(51.5074, -0.1278, { iata: 'lhr' }))!.iata).toBe('LHR');
    });

    test('code filters accept padded input', async () => {
        expect((await lib.findAirports({ iata: ' LHR ' }))[0].icao).toBe('EGLL');
        expect((await lib.findAirports({ icao: ' egll ' }))[0].iata).toBe('LHR');
        expect((await lib.findAirports({ country_code: ' gb ', type: ' Large_Airport ' })).length).toBeGreaterThan(5);
        expect((await lib.findAirports({ city_code: 'lon ' })).length).toBeGreaterThan(1);
        expect(await lib.getAirportCount({ continent: ' eu ' })).toBeGreaterThan(100);
        expect((await lib.search('london', { country_code: ' gb ' }))[0].country_code).toBe('GB');
    });

    test('FAA identifiers are stored separately from ICAO', async () => {
        const [ate]: Airport[] = await lib.getAirportByIata('ATE');
        expect(ate.icao).toBe('');
        expect(ate.faa_code).toBe('80F');
        expect(ate.radarbox_url).toBe('');
        const found: Airport[] = await lib.findAirports({ faa_code: '80F' });
        expect(found).toHaveLength(1);
    });
});

describe('Tool dispatcher', () => {
    test('executeTool maps schema arguments to library calls', async () => {
        const [lhr]: Airport[] = await lib.executeTool('getAirportByIata', { iataCode: 'LHR' }) as Airport[];
        expect(lhr.city).toBe('London');

        const results: AirportSearchResult[] = await lib.executeTool('search', { query: 'New York', limit: 3 }) as AirportSearchResult[];
        expect(results).toHaveLength(3);
        expect(results[0].iata).toBe('JFK');

        const nearby: Array<Airport & { distance: number }> = await lib.executeTool('findNearbyAirports', {
            lat: 51.5074, lon: -0.1278, radiusKm: 40,
        }) as Array<Airport & { distance: number }>;
        expect(nearby.some(a => a.iata === 'LHR')).toBe(true);

        const count: number = await lib.executeTool('getAirportCount', { country_code: 'GB' }) as number;
        expect(count).toBeGreaterThan(100);
    });

    test('executeTool rejects unknown tools', async () => {
        await expect(lib.executeTool('notATool', {})).rejects.toThrow(/Unknown tool: notATool/);
    });

    test('the dispatcher knows every tool in the schema', async () => {
        const { airportTools } = require('../lib/tools.js');
        const error: Error = await lib.executeTool('notATool', {}).catch((err: Error) => err);
        expect(error.message).toContain('Unknown tool: notATool');
        for (const tool of airportTools) {
            expect(error.message).toContain(tool.name);
        }
    });
});

describe('Browser bundle', () => {
    test('UMD bundle exposes the same API as the Node build', async () => {
        const umd = require('../dist/airport-data.min.js');
        expect(typeof umd.getAirportByIata).toBe('function');
        expect(typeof umd.executeTool).toBe('function');
        const [lhr]: Airport[] = await umd.getAirportByIata('LHR');
        expect(lhr.city).toBe('London');
        const [sin]: Airport[] = await umd.getAirportByIata('SIN');
        expect(sin.country_code).toBe('SG');
    });

    test('lite UMD bundle omits link fields', async () => {
        const umdLite = require('../dist/airport-data.lite.min.js');
        const [lhr]: Airport[] = await umdLite.getAirportByIata('LHR');
        expect(lhr.website).toBeUndefined();
        expect(lhr.wikipedia).toBeUndefined();
        const links = await umdLite.getAirportLinks('LHR');
        expect(links.website).toBeUndefined();
    });
});

describe('Nearby airports', () => {
    test('results are sorted by distance and carry a distance in km', async () => {
        const nearby: Array<Airport & { distance: number }> = await lib.findNearbyAirports(51.5074, -0.1278, 60);
        expect(nearby.length).toBeGreaterThan(3);
        for (const airport of nearby) {
            expect(typeof airport.distance).toBe('number');
            expect(Number.isFinite(airport.distance)).toBe(true);
        }
        const distances = nearby.map(a => a.distance);
        expect(distances).toEqual([...distances].sort((a, b) => a - b));
        const lhr = nearby.find(a => a.iata === 'LHR')!;
        expect(lhr.distance).toBeGreaterThan(20);
        expect(lhr.distance).toBeLessThan(30);
    });

    test('the returned airport objects are copies', async () => {
        const first: Array<Airport & { distance: number }> = await lib.findNearbyAirports(51.5074, -0.1278, 30);
        const lhr = first.find(a => a.iata === 'LHR')!;
        lhr.city = 'Mutated';
        const second: Array<Airport> = await lib.findNearbyAirports(51.5074, -0.1278, 30);
        expect(second.find(a => a.iata === 'LHR')!.city).toBe('London');
    });

    test('an optional limit caps the results', async () => {
        const capped: Array<Airport & { distance: number }> = await lib.findNearbyAirports(51.5074, -0.1278, 60, 2);
        expect(capped).toHaveLength(2);
        expect(capped[0].distance).toBeLessThanOrEqual(capped[1].distance);
        await expect(lib.findNearbyAirports(51.5074, -0.1278, 60, 1.5)).rejects.toThrow(/limit/i);
        await expect(lib.findNearbyAirports(51.5074, -0.1278, 60, 0)).rejects.toThrow(/limit/i);
    });
});

describe('Airports by type', () => {
    test('an optional limit caps the results', async () => {
        const all: Airport[] = await lib.getAirportsByType('large_airport');
        expect(all.length).toBeGreaterThan(3);
        expect(await lib.getAirportsByType('large_airport', 3)).toHaveLength(3);
        expect((await lib.getAirportsByType('airport', 5)).length).toBeLessThanOrEqual(5);
        await expect(lib.getAirportsByType('large_airport', 2.5)).rejects.toThrow(/limit/i);
    });
});

describe('Reassigned airport codes', () => {
    test('Alexandria International uses ALY/HEAX and El Nouzha is closed', async () => {
        const [aly]: Airport[] = await lib.getAirportByIata('ALY');
        expect(aly.airport).toBe('Alexandria International Airport');
        expect(aly.icao).toBe('HEAX');
        expect(aly.flightradar24_url).toContain('/ALY');
        await expect(lib.getAirportByIata('HBE')).rejects.toThrow(/No data found/);
        await expect(lib.getAirportByIcao('HEBA')).rejects.toThrow(/No data found/);

        const [nouzha]: Airport[] = await lib.findAirports({ airport: 'El Nouzha Airport' });
        expect(nouzha.type).toBe('closed');
        expect(nouzha.iata).toBe('');
        expect(nouzha.icao).toBe('');
        expect(nouzha.scheduled_service).toBe('FALSE');
        expect(nouzha.flightradar24_url).toBe('');
    });

    test('Zaozhuang Yiyun (opened December 2026) is included (#272)', async () => {
        const [zzh]: Airport[] = await lib.getAirportByIata('ZZH');
        expect(zzh).toMatchObject({ icao: 'ZSZF', country_code: 'CN', time: 'Asia/Shanghai', city: 'Zaozhuang', runway_length: 8530 });
        expect(await lib.isAirportOperational('ZSZF')).toBe(true);
    });

    test('Manas keeps its new BSZ/FRU-context codes', async () => {
        const [bsz]: Airport[] = await lib.getAirportByIata('BSZ');
        expect(bsz.icao).toBe('UCFM');
        expect(bsz.airport).toBe('Manas International Airport');
        expect(bsz.flightradar24_url).toContain('/BSZ');
        expect(bsz.city_code).toBe('BSZ');
        expect((await lib.getAirportsByCityCode('BSZ')).map((a: Airport) => a.iata)).toEqual(['BSZ']);
        await expect(lib.getAirportByIata('FRU')).rejects.toThrow(/No data found/);
    });
});

describe('Package layout', () => {
    test('the dataset is stored once and shared by the CJS and ESM entries', () => {
        const fs = require('node:fs');
        expect(fs.statSync('lib/payload.full.js').size).toBeGreaterThan(1_000_000);
        expect(fs.statSync('lib/payload.lite.js').size).toBeGreaterThan(400_000);
        expect(fs.statSync('lib/index.js').size).toBeLessThan(200_000);
        expect(fs.statSync('lib/index.mjs').size).toBeLessThan(200_000);
        expect(fs.statSync('lib/lite.js').size).toBeLessThan(200_000);
        expect(fs.statSync('lib/lite.mjs').size).toBeLessThan(200_000);
        expect(fs.readFileSync('lib/index.js', 'utf8')).toContain('payload.full.js');
        expect(fs.readFileSync('lib/index.mjs', 'utf8')).toContain('payload.full.js');
        expect(fs.readFileSync('lib/lite.js', 'utf8')).toContain('payload.lite.js');
        expect(fs.readFileSync('lib/lite.mjs', 'utf8')).toContain('payload.lite.js');
    });
});
