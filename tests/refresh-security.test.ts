import {
    checkRefreshAnomalies,
    httpUrl,
    loadText,
    validateDownloadUrl,
    type AirportRecord,
} from '../scripts/refresh_ourairports';

function makeRecord(overrides: Partial<AirportRecord> = {}): AirportRecord {
    return {
        iata: 'AAA',
        icao: 'AAAA',
        time: 'UTC',
        utc: 0,
        country_code: 'US',
        continent: 'NA',
        airport: 'Test Airport',
        latitude: 10,
        longitude: 20,
        elevation_ft: 100,
        type: 'small_airport',
        scheduled_service: 'TRUE',
        wikipedia: 'https://en.wikipedia.org/wiki/Test_Airport',
        website: 'https://example.com',
        runway_length: 5000,
        flightradar24_url: 'https://www.flightradar24.com/airport/AAA',
        radarbox_url: 'https://www.radarbox.com/airport/AAAA',
        flightaware_url: 'https://www.flightaware.com/live/airport/AAAA',
        city: 'Testville',
        city_code: 'AAA',
        ...overrides,
    };
}

describe('scripts/refresh_ourairports security hardening (#244)', () => {
    describe('httpUrl normalization and validation', () => {
        test('accepts and normalizes valid http(s) URLs', () => {
            expect(httpUrl('  https://EXAMPLE.com/airport  ')).toBe('https://example.com/airport');
            expect(httpUrl('http://example.org')).toBe('http://example.org/');
        });

        test.each([
            '',
            '   ',
            'javascript:alert(1)',
            'data:text/html,<script>alert(1)</script>',
            'file:///etc/passwd',
            'ftp://example.com/file',
            'https://user:pass@example.com/',
            'https://example.com/has space',
            'not a url',
        ])('rejects unsafe or invalid URL: %j', (raw) => {
            expect(httpUrl(raw)).toBe('');
        });
    });

    describe('validateDownloadUrl', () => {
        const allowed = new Set(['davidmegginson.github.io']);

        test('allows HTTPS URLs on allowed hosts', () => {
            const parsed = validateDownloadUrl('https://davidmegginson.github.io/ourairports-data/airports.csv', allowed);
            expect(parsed.hostname).toBe('davidmegginson.github.io');
        });

        test('rejects non-HTTPS, unexpected host, and embedded credentials', () => {
            expect(() => validateDownloadUrl('http://davidmegginson.github.io/a.csv', allowed)).toThrow(/non-HTTPS/);
            expect(() => validateDownloadUrl('https://evil.example.com/a.csv', allowed)).toThrow(/unexpected download host/);
            expect(() => validateDownloadUrl('https://u:p@davidmegginson.github.io/a.csv', allowed)).toThrow(/embedded credentials/);
        });
    });

    describe('loadText byte cap and redirect checks', () => {
        const allowed = new Set(['davidmegginson.github.io']);
        const baseUrl = 'https://davidmegginson.github.io/ourairports-data/airports.csv';

        test('rejects response exceeding content-length limit without retrying', async () => {
            const fetchImpl = vi.fn(async () => new Response('x'.repeat(20), {
                status: 200,
                headers: { 'content-length': '20' },
            }));
            await expect(loadText(undefined, baseUrl, { maxBytes: 10, allowedHosts: allowed, attempts: 3, fetchImpl }))
                .rejects.toThrow(/exceeds byte limit/);
            expect(fetchImpl).toHaveBeenCalledTimes(1);
        });

        test('rejects streamed response exceeding byte limit when content-length is absent', async () => {
            const stream = new ReadableStream({
                start(controller) {
                    controller.enqueue(new Uint8Array(6));
                    controller.enqueue(new Uint8Array(6));
                    controller.close();
                },
            });
            const fetchImpl = vi.fn(async () => new Response(stream, { status: 200 }));
            await expect(loadText(undefined, baseUrl, { maxBytes: 10, allowedHosts: allowed, attempts: 3, fetchImpl }))
                .rejects.toThrow(/exceeds byte limit/);
            expect(fetchImpl).toHaveBeenCalledTimes(1);
        });

        test('rejects non-HTTPS and cross-host redirects', async () => {
            const httpRedirect = vi.fn(async () => new Response(null, {
                status: 302,
                headers: { location: 'http://davidmegginson.github.io/other.csv' },
            }));
            await expect(loadText(undefined, baseUrl, { allowedHosts: allowed, attempts: 3, fetchImpl: httpRedirect }))
                .rejects.toThrow(/non-HTTPS/);
            expect(httpRedirect).toHaveBeenCalledTimes(1);

            const evilRedirect = vi.fn(async () => new Response(null, {
                status: 302,
                headers: { location: 'https://attacker.example/evil.csv' },
            }));
            await expect(loadText(undefined, baseUrl, { allowedHosts: allowed, attempts: 3, fetchImpl: evilRedirect }))
                .rejects.toThrow(/unexpected download host/);
            expect(evilRedirect).toHaveBeenCalledTimes(1);
        });

        test('follows allowed HTTPS redirect and enforces maxRedirects', async () => {
            let calls = 0;
            const fetchImpl = vi.fn(async () => {
                calls++;
                if (calls === 1) {
                    return new Response(null, {
                        status: 302,
                        headers: { location: '/ourairports-data/v2/airports.csv' },
                    });
                }
                return new Response('ok', { status: 200 });
            });
            expect(await loadText(undefined, baseUrl, { allowedHosts: allowed, fetchImpl })).toBe('ok');

            const loopFetch = vi.fn(async () => new Response(null, {
                status: 302,
                headers: { location: baseUrl },
            }));
            await expect(loadText(undefined, baseUrl, { allowedHosts: allowed, maxRedirects: 2, fetchImpl: loopFetch }))
                .rejects.toThrow(/Too many redirects/);
        });
    });

    describe('checkRefreshAnomalies', () => {
        test('passes when changes are within thresholds', () => {
            const before = [makeRecord({ iata: 'AAA', icao: 'AAAA' })];
            const after = [
                makeRecord({ iata: 'AAA', icao: 'AAAA' }),
                makeRecord({ iata: 'BBB', icao: 'BBBB' }),
            ];
            const result = checkRefreshAnomalies(before, after, {
                maxAdded: 5,
                maxRemoved: 0,
                maxRecordDeltaRatio: 2,
                maxCoordinateChanges: 1,
                maxUrlHostChanges: 1,
            });
            expect(result.ok).toBe(true);
            expect(result.stats.added).toBe(1);
        });

        test('flags bulk additions, removals, coordinate shifts, and URL host changes', () => {
            const before = [
                makeRecord({ iata: 'AAA', icao: 'AAAA', latitude: 10, website: 'https://a.example' }),
                makeRecord({ iata: 'BBB', icao: 'BBBB', latitude: 20, website: 'https://b.example' }),
            ];
            const after = [
                makeRecord({ iata: 'AAA', icao: 'AAAA', latitude: 11, website: 'https://evil.example' }),
                makeRecord({ iata: 'CCC', icao: 'CCCC' }),
                makeRecord({ iata: 'DDD', icao: 'DDDD' }),
            ];
            const result = checkRefreshAnomalies(before, after, {
                maxAdded: 1,
                maxRemoved: 0,
                maxRecordDeltaRatio: 0.1,
                maxCoordinateChanges: 0,
                maxUrlHostChanges: 0,
            });
            expect(result.ok).toBe(false);
            expect(result.errors.join('\n')).toMatch(/Too many records added/);
            expect(result.errors.join('\n')).toMatch(/Unexpected records removed/);
            expect(result.errors.join('\n')).toMatch(/Record count changed/);
            expect(result.errors.join('\n')).toMatch(/Too many coordinate changes/);
            expect(result.errors.join('\n')).toMatch(/Too many URL host changes/);
        });
    });
});
