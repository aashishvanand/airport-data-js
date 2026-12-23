import type { Airport } from '../types/index';

const lib = require('../lib/index.js');

type Position = [number, number];

describe('distanceAndBearing (#261)', () => {
    test('gives the distance of calculateDistance and both bearings', async () => {
        const leg = await lib.distanceAndBearing('LHR', 'JFK');
        expect(leg.distanceKm).toBe(await lib.calculateDistance('LHR', 'JFK'));
        expect(leg.initialBearing).toBeCloseTo(287.9, 0);
        expect(leg.finalBearing).toBeCloseTo(231.3, 0);
    });

    test('the way back starts opposite to the arrival bearing', async () => {
        const out = await lib.distanceAndBearing('SYD', 'SCL');
        const back = await lib.distanceAndBearing('SCL', 'SYD');
        expect(back.initialBearing).toBeCloseTo((out.finalBearing + 180) % 360, 6);
        expect(back.distanceKm).toBeCloseTo(out.distanceKm, 6);
    });

    test('same airport is all zeros, unknown airports are null', async () => {
        expect(await lib.distanceAndBearing('LHR', 'EGLL')).toEqual({ distanceKm: 0, initialBearing: 0, finalBearing: 0 });
        expect(await lib.distanceAndBearing('LHR', 'ZZZ')).toBeNull();
    });

    test('is available through executeTool', async () => {
        expect(await lib.executeTool('distanceAndBearing', { fromCode: 'LHR', toCode: 'JFK' }))
            .toEqual(await lib.distanceAndBearing('LHR', 'JFK'));
    });
});

describe('getRouteGeoJSON (#261)', () => {
    test('has one line per leg, then one point per distinct airport', async () => {
        const route = await lib.getRouteGeoJSON(['lhr', 'SIN', 'LHR']);
        expect(route.type).toBe('FeatureCollection');
        expect(route.features.map((f: any) => f.geometry.type)).toEqual(['LineString', 'LineString', 'Point', 'Point']);
        expect(route.features[0].properties).toEqual({ from: 'LHR', to: 'SIN', ...await lib.distanceAndBearing('LHR', 'SIN') });
        const [lhr]: Airport[] = await lib.getAirportByIata('LHR');
        const line: Position[] = route.features[0].geometry.coordinates;
        expect(line[0][0]).toBeCloseTo(lhr.longitude, 5);
        expect(line[0][1]).toBeCloseTo(lhr.latitude, 5);
        expect(route.features[2].properties.iata).toBe('LHR');
    });

    test('lines follow the great circle', async () => {
        const { geometry, properties } = (await lib.getRouteGeoJSON(['LHR', 'JFK'])).features[0];
        // The great circle peaks well north of both airports (51.5 and 40.6).
        expect(Math.max(...geometry.coordinates.map((p: Position) => p[1]))).toBeGreaterThan(53);
        const rad = Math.PI / 180;
        let length = 0;
        for (let i = 1; i < geometry.coordinates.length; i++) {
            const [[lon0, lat0], [lon1, lat1]] = [geometry.coordinates[i - 1], geometry.coordinates[i]];
            const h = Math.sin((lat1 - lat0) * rad / 2) ** 2
                + Math.cos(lat0 * rad) * Math.cos(lat1 * rad) * Math.sin((lon1 - lon0) * rad / 2) ** 2;
            length += 2 * 6371 * Math.asin(Math.sqrt(h));
        }
        expect(length).toBeCloseTo(properties.distanceKm, 1);
    });

    test.each([['NRT', 'LAX', 180], ['LAX', 'NRT', -180], ['AKL', 'HNL', 180]])(
        '%s-%s is cut at the antimeridian', async (from, to, edge) => {
            const { geometry } = (await lib.getRouteGeoJSON([from, to])).features[0];
            expect(geometry.type).toBe('MultiLineString');
            expect(geometry.coordinates).toHaveLength(2);
            const [a, b]: Position[][] = geometry.coordinates;
            expect(a[a.length - 1][0]).toBe(edge);
            expect(b[0][0]).toBe(-edge);
            expect(a[a.length - 1][1]).toBe(b[0][1]);
            for (const line of [a, b]) {
                for (let i = 1; i < line.length; i++) expect(Math.abs(line[i][0] - line[i - 1][0])).toBeLessThan(180);
            }
        },
    );

    test('rejects bad input', async () => {
        await expect(lib.getRouteGeoJSON(['LHR'])).rejects.toThrow(/at least 2/);
        await expect(lib.getRouteGeoJSON('LHR')).rejects.toThrow(/at least 2/);
        await expect(lib.getRouteGeoJSON(['LHR', 'ZZZ'])).rejects.toThrow(/not found airport codes: ZZZ/);
        await expect(lib.getRouteGeoJSON(new Array(101).fill('LHR'))).rejects.toThrow(/Too many/);
    });
});

describe('airportsToGeoJSON (#261)', () => {
    test('converts lookup results, keeping extra fields and skipping nulls', async () => {
        const near = await lib.findNearbyAirports(51.5074, -0.1278, 50, 2);
        const { features } = lib.airportsToGeoJSON([...near, null]);
        expect(features).toHaveLength(2);
        expect(features[0].geometry).toEqual({ type: 'Point', coordinates: [near[0].longitude, near[0].latitude] });
        expect(features[0].properties.distance).toBe(near[0].distance);
        expect(features[0].properties).not.toHaveProperty('latitude');
        expect(() => lib.airportsToGeoJSON('LHR')).toThrow(/must be an array/);
    });
});
