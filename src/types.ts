// Use the library's own record type so the UI can't drift from the real data shape
// (numbers for coordinates/elevation/runway, "TRUE"/"FALSE" strings for scheduled_service).
export type { Airport, AirportWithDistance, AirportLinks } from 'airport-data-js';

export type SearchType = 'iata' | 'icao' | 'name' | 'country' | 'continent' | 'type' | 'timezone';
