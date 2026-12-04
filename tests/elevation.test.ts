import { applyElevations, buildElevationIndex, ElevationRow, ElevationTarget } from '../scripts/elevation';

const row = (fields: Partial<ElevationRow>): ElevationRow => ({
    ident: '', icao_code: '', gps_code: '', iata_code: '', latitude_deg: '0', longitude_deg: '0', elevation_ft: '', ...fields,
});
const airport = (fields: Partial<ElevationTarget>): ElevationTarget => ({
    iata: '', icao: '', latitude: 0, longitude: 0, elevation_ft: null, ...fields,
});

describe('scripts/elevation', () => {
    test('a repeated code is matched by whichever row lies near the airport', () => {
        const rows = [
            row({ iata_code: 'XXA', latitude_deg: '40', longitude_deg: '40', elevation_ft: '5000' }), // far away
            row({ iata_code: 'XXA', latitude_deg: '10.01', longitude_deg: '10', elevation_ft: '120' }),
        ];
        const target = airport({ iata: 'XXA', latitude: 10, longitude: 10 });
        applyElevations([target], buildElevationIndex(rows));
        expect(target.elevation_ft).toBe(120);
    });

    test('an impossible OurAirports value keeps a plausible current one and clears an impossible one', () => {
        const rows = [
            row({ icao_code: 'XXXA', elevation_ft: '20000' }),
            row({ icao_code: 'XXXB', elevation_ft: '20000' }),
        ];
        const kept = airport({ icao: 'XXXA', elevation_ft: 350 });
        const cleared = airport({ icao: 'XXXB', elevation_ft: 19000 });
        applyElevations([kept, cleared], buildElevationIndex(rows));
        expect(kept.elevation_ft).toBe(350);
        expect(cleared.elevation_ft).toBeNull();
    });
});
