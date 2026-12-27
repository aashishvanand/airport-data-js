/**
 * Audit 2026-11-16: executeTool dispatch, runtime argument validation, and filter
 * validation. These run against the built library, like the other suites.
 */
const lib = require('../lib/index.js');
const { airportTools } = require('../lib/tools.js');

describe('executeTool dispatch', () => {
    test.each(['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf'])(
        'inherited name %s is an unknown tool, not an Object.prototype member',
        async (name) => {
            await expect(lib.executeTool(name, {})).rejects.toThrow(/^Unknown tool/);
        },
    );

    test('non-string names are rejected', async () => {
        await expect(lib.executeTool(42 as any, {})).rejects.toThrow(/^Unknown tool/);
        await expect(lib.executeTool(undefined as any)).rejects.toThrow(/^Unknown tool/);
    });

    test('every tool definition has a dispatcher and every dispatcher a definition', async () => {
        const names: string[] = airportTools.map((t: { name: string }) => t.name);
        const listed = await lib.executeTool('nope', {}).catch((e: Error) => e.message);
        const available = String(listed).split('Available tools: ')[1].split(', ');
        expect([...available].sort()).toEqual([...names].sort());
    });

    test('executeTool preserves inferred result types for known tool literals (#256)', async () => {
        const typedLib: typeof import('../src/index') = lib;
        const lhr = await typedLib.executeTool('getAirportByIata', { iataCode: 'LHR' });
        expect(lhr[0].iata).toBe('LHR');
        const count: number = await typedLib.executeTool('getAirportCount');
        expect(count).toBeGreaterThan(1000);
        const distance: number | null = await typedLib.executeTool('calculateDistance', { code1: 'LHR', code2: 'JFK' });
        expect(distance).toBeGreaterThan(5000);
        // Names only known at runtime stay loosely typed.
        const dynamicName: string = 'getAirportCount';
        const dynamic: unknown = await typedLib.executeTool(dynamicName, { country_code: 'SG' });
        expect(dynamic).toBeGreaterThan(0);
        // Undeclared arguments and values typed as an interface are accepted.
        await typedLib.executeTool('getAirportByIata', { iataCode: 'LHR', extra: 1 });
        const filters: import('../src/index').AirportFilters = { country_code: 'SG' };
        await typedLib.executeTool('findAirports', filters);
        // Wrong or missing arguments for a known name are compile errors (checked by typecheck:tests).
        // @ts-expect-error misspelled argument
        await expect(typedLib.executeTool('getAirportByIata', { iata: 'LHR' })).rejects.toThrow(/iataCode is required/);
        // @ts-expect-error wrong type
        await expect(typedLib.executeTool('getAirportByIata', { iataCode: 1, extra: 1 })).rejects.toThrow(/iataCode must be a string/);
        // @ts-expect-error the tool takes a date string only
        await expect(typedLib.executeTool('formatAirportTime', { code: 'LHR', date: 0 })).rejects.toThrow(/date must be a string/);
        // @ts-expect-error the tool takes one locale only
        await expect(typedLib.executeTool('formatAirportTime', { code: 'LHR', locale: ['en-US'] })).rejects.toThrow(/locale must be a string/);
        // @ts-expect-error missing arguments
        await expect(typedLib.executeTool('getAirportByIata')).rejects.toThrow(/iataCode is required/);
    });

    test('every tool has a typed entry in ToolArgsMap', () => {
        // Record<ToolName, true> fails to compile when a name is missing or extra.
        const typed: Record<import('../src/index').ToolName, true> = {
            getAirportByIata: true, getAirportByIcao: true, getAirportByFaaCode: true, getAirportByAnyCode: true,
            getAirportByCountryCode: true, getAirportByContinent: true, searchByName: true, findNearbyAirports: true,
            getAirportsByType: true, getAutocompleteSuggestions: true, calculateDistance: true, distanceAndBearing: true, getAirportLinks: true,
            getAirportsByTimezone: true, findAirports: true, getAirportStatsByCountry: true, getAirportStatsByContinent: true,
            getLargestAirportsByContinent: true, getMultipleAirports: true, calculateDistanceMatrix: true, findNearestAirport: true,
            validateIataCode: true, validateIcaoCode: true, getAirportCount: true, isAirportOperational: true, search: true,
            getAirportsByCity: true, getAirportsByCityCode: true, getUtcOffset: true, getLocalTime: true, convertAirportTime: true, formatAirportTime: true,
        };
        expect(Object.keys(typed).sort()).toEqual(airportTools.map((t: { name: string }) => t.name).sort());
    });

    test('single-source dispatch metadata matches schema properties and stays out of airportTools (#255)', () => {
        const { toolDispatchSpecs } = require('../lib/tools.js');
        expect(toolDispatchSpecs.map((s: { name: string }) => s.name)).toEqual(
            airportTools.map((t: { name: string }) => t.name),
        );
        for (let i = 0; i < airportTools.length; i++) {
            const tool = airportTools[i];
            const spec = toolDispatchSpecs[i];
            expect(tool).not.toHaveProperty('dispatch');
            const props = new Set(Object.keys(tool.parameters.properties));
            for (const mapping of spec.args) {
                if (mapping.kind === 'arg') expect(props.has(mapping.key)).toBe(true);
                if (mapping.kind === 'object') {
                    for (const k of mapping.keys) expect(props.has(k)).toBe(true);
                }
                if (mapping.kind === 'restObject') {
                    for (const k of mapping.exclude) expect(props.has(k)).toBe(true);
                }
            }
        }
    });
});

describe('executeTool argument validation', () => {
    test.each([
        ['getAirportByIata', {}, /iataCode is required/],
        ['getAirportByIata', { iataCode: 123 }, /iataCode must be a string, got number/],
        ['getAirportByIata', { iataCode: 'LHRX' }, /does not match/],
        ['findNearbyAirports', { lat: 'x', lon: 0 }, /lat must be a finite number/],
        ['findNearbyAirports', { lat: 91, lon: 0 }, /lat must be <= 90/],
        ['findNearbyAirports', { lat: NaN, lon: 0 }, /finite number/],
        ['search', { query: 'lo', limit: 1.5 }, /limit must be an integer/],
        ['search', { query: 'x' }, /at least 2 characters/],
        ['search', { query: 'london', types: ['airfield'] }, /types\[0\] must be one of/],
        ['search', { query: 'london', types: 'large_airport' }, /types must be an array/],
        ['getMultipleAirports', { codes: [] }, /at least 1 item/],
        ['findAirports', { continent: 'XX' }, /continent must be one of/],
        ['getAirportsByCity', { city: 'x'.repeat(101) }, /at most 100 characters/],
        ['getAirportsByCity', { city: 'x'.repeat(5000) }, /longer than 1000/],
    ])('%s %j is rejected', async (name, args, message) => {
        await expect(lib.executeTool(name, args)).rejects.toThrow(message);
    });

    test('values the API normalizes pass the check as they did in 4.x', async () => {
        const eu = await lib.getAirportCount({ continent: 'EU' });
        expect(await lib.executeTool('getAirportCount', { continent: 'eu' })).toBe(eu);
        expect(await lib.executeTool('getAirportCount', { continent: ' EU ', type: 'Large_Airport' }))
            .toBe(await lib.getAirportCount({ continent: 'EU', type: 'large_airport' }));
        const lhr = await lib.executeTool('getAirportByIata', { iataCode: ' lhr ' }) as { iata: string }[];
        expect(lhr[0].iata).toBe('LHR');
        await expect(lib.executeTool('getAirportCount', { continent: 'xx' })).rejects.toThrow(/continent must be one of/);
    });

    test('values are passed on in the normalized form that was checked', async () => {
        const byRunway = await lib.getLargestAirportsByContinent('EU', 3, 'runway');
        expect(await lib.executeTool('getLargestAirportsByContinent', { continentCode: 'EU', limit: 3, sortBy: ' runway ' }))
            .toEqual(byRunway);
        const large = await lib.getAirportsByType('large_airport', 5);
        expect(large.length).toBeGreaterThan(0);
        expect(await lib.executeTool('getAirportsByType', { type: ' large_airport ', limit: 5 })).toEqual(large);
        expect(await lib.executeTool('getAirportsByType', { type: 'Large_Airport', limit: 5 })).toEqual(large);
        const lhr = await lib.executeTool('search', { query: 'heathrow', types: [' Large_Airport '], country_code: ' gb ' }) as { iata: string }[];
        expect(lhr.some(a => a.iata === 'LHR')).toBe(true);
    });

    test('inherited argument values are checked too', async () => {
        const args = Object.create({ continent: 'XX' });
        await expect(lib.executeTool('getAirportCount', args)).rejects.toThrow(/continent must be one of/);
    });

    test('inherited options reach formatAirportTime', async () => {
        const args = Object.create({ code: 'LHR', date: '2026-07-01T12:00:00Z', locale: 'de-DE' });
        expect(await lib.executeTool('formatAirportTime', args)).toBe(
            await lib.formatAirportTime('LHR', { date: '2026-07-01T12:00:00Z', locale: 'de-DE' }),
        );
    });

    test('undeclared arguments are ignored by the check, as in 4.x', async () => {
        const lhr = await lib.executeTool('getAirportByIata', { iataCode: 'LHR', extra: 1 });
        expect(lhr[0].iata).toBe('LHR');
        const london = await lib.executeTool('findAirports', { city: 'London' });
        expect(london.length).toBeGreaterThan(0);
        expect(london.every((a: { city: string }) => a.city === 'London')).toBe(true);
    });

    test('a "__proto__" argument does not become the prototype', async () => {
        const total = await lib.getAirportCount();
        expect(await lib.executeTool('getAirportCount', JSON.parse('{"__proto__":{"continent":"XX"}}'))).toBe(total);
        expect(await lib.executeTool('formatAirportTime', JSON.parse('{"code":"LHR","date":"2026-07-01T12:00:00Z","__proto__":{"locale":"de-DE"}}')))
            .toBe(await lib.formatAirportTime('LHR', { date: '2026-07-01T12:00:00Z' }));
    });

    test('non-enumerable arguments reach the function', async () => {
        const args = Object.defineProperties({}, { lat: { value: 51.47 }, lon: { value: -0.45 }, radiusKm: { value: 5 } });
        const nearby = await lib.executeTool('findNearbyAirports', args);
        expect(nearby.map((a: { iata: string }) => a.iata)).toContain('LHR');
    });

    test.each([null, [], 'LHR'])('non-object arguments %j are rejected or treated as empty', async (args) => {
        if (args === null) {
            await expect(lib.executeTool('getAirportCount', null)).resolves.toBeGreaterThan(1000);
        } else {
            await expect(lib.executeTool('getAirportCount', args as any)).rejects.toThrow(/arguments must be an object/);
        }
    });

    test('options now in the schema work: search types and fuzzy, filters for nearest and count', async () => {
        const results = await lib.executeTool('search', { query: 'london', types: ['large_airport'], fuzzy: false });
        expect(results.length).toBeGreaterThan(0);
        expect(results.every((r: { type: string }) => r.type === 'large_airport')).toBe(true);
        const nearest = await lib.executeTool('findNearestAirport', {
            lat: 51.47, lon: -0.45, has_scheduled_service: true, min_runway_ft: 10000,
        });
        expect(nearest.iata).toBe('LHR');
        const count = await lib.executeTool('getAirportCount', { country_code: 'gb', type: 'large_airport' });
        expect(count).toBeGreaterThan(0);
        const nyc = await lib.executeTool('findAirports', { city_code: 'NYC' });
        expect(nyc.map((a: { iata: string }) => a.iata)).toEqual(expect.arrayContaining(['JFK', 'LGA', 'EWR']));
    });
});

describe('filter objects are validated before use', () => {
    test.each([[[]], [null], ['GB'], [42]])('getAirportCount(%j) throws a clear error', async (filters) => {
        await expect(lib.getAirportCount(filters)).rejects.toThrow('Invalid filters');
    });

    test.each([[[]], [null], ['GB']])('findNearestAirport(lat, lon, %j) throws a clear error', async (filters) => {
        await expect(lib.findNearestAirport(51.47, -0.45, filters)).rejects.toThrow('Invalid filters');
    });

    test('filters with only undefined values behave like no filters', async () => {
        const total = await lib.getAirportCount();
        expect(await lib.getAirportCount({ type: undefined })).toBe(total);
        const plain = await lib.findNearestAirport(51.47, -0.45);
        expect((await lib.findNearestAirport(51.47, -0.45, { type: undefined })).iata).toBe(plain.iata);
    });

    test('getAirportsByCity caps the length', async () => {
        await expect(lib.getAirportsByCity('a'.repeat(101))).rejects.toThrow('at most 100 characters');
        expect((await lib.getAirportsByCity('London')).length).toBeGreaterThan(0);
    });
});
