import type { Airport } from 'airport-data-js';

// The full dataset is ~1.3 MB minified (~1.15 MB gzipped: it's an already-compressed
// payload), so client code must never import 'airport-data-js' statically — that would put
// it in the initial bundle of every page. Load it on demand instead; the promise is shared
// so the chunk is fetched and decoded once per page load.
type AirportDataModule = typeof import('airport-data-js');

let modulePromise: Promise<AirportDataModule> | null = null;

export function loadAirportData(): Promise<AirportDataModule> {
    if (!modulePromise) {
        modulePromise = import('airport-data-js');
        // Let a failed chunk load (offline, deploy mid-session) be retried on the next call.
        modulePromise.catch(() => { modulePromise = null; });
    }
    return modulePromise;
}

/** Looks up one airport by a 3-letter IATA or 4-letter ICAO code. */
export async function getAirportByCode(code: string): Promise<Airport | null> {
    const lib = await loadAirportData();
    const normalized = code.trim().toUpperCase();
    if (normalized.length === 3) return (await lib.getAirportByIata(normalized))[0] ?? null;
    if (normalized.length === 4) return (await lib.getAirportByIcao(normalized))[0] ?? null;
    return null;
}

/** The dataset stores scheduled_service as the strings "TRUE"/"FALSE" ("FALSE" is truthy). */
export function hasScheduledService(airport: Pick<Airport, 'scheduled_service'>): boolean {
    const value = airport.scheduled_service;
    return value === true || (typeof value === 'string' && value.toUpperCase() === 'TRUE');
}

/**
 * Primary display/URL code: the IATA code when it's a valid 3-letter one, else ICAO. (The
 * library rejects IATA lookups containing digits, so e.g. "YR6" can't be the canonical URL.)
 */
export function primaryCode(airport: Pick<Airport, 'iata' | 'icao'>): string {
    return /^[A-Z]{3}$/.test(airport.iata) ? airport.iata : airport.icao;
}

/** Stable React key: codes can be empty for some records, so fall back to name + coordinates. */
export function airportKey(airport: Airport): string {
    return airport.iata || airport.icao || `${airport.airport}@${airport.latitude},${airport.longitude}`;
}

const numberFormat = new Intl.NumberFormat('en-US');

/** "10,050 ft", or "N/A" for null/undefined (0 is a real value, e.g. sea-level airports). */
export function formatFeet(value: number | null | undefined): string {
    return value == null ? 'N/A' : `${numberFormat.format(value)} ft`;
}
