/**
 * Downloads the OurAirports exports once, so that refresh_ourairports.ts and
 * build_runways.ts can work from the same copy (used by the data refresh workflow).
 *
 * Usage: npm run download:ourairports -- <directory>
 */

import fs from 'node:fs';
import path from 'node:path';
import { loadText, OURAIRPORTS_URL, RUNWAYS_URL } from './refresh_ourairports';

async function main(): Promise<void> {
    const dir = process.argv[2];
    if (!dir) throw new Error('Pass the directory to download to');
    fs.mkdirSync(dir, { recursive: true });
    await Promise.all([OURAIRPORTS_URL, RUNWAYS_URL].map(async url => {
        const file = path.join(dir, path.basename(url));
        fs.writeFileSync(file, await loadText(undefined, url));
        console.log(`Wrote ${file}`);
    }));
}

if (require.main === module) {
    main().catch(err => {
        console.error('Error downloading OurAirports data:', err);
        process.exit(1);
    });
}
