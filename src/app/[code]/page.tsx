import type { Metadata } from 'next';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import Link from 'next/link';
import { Box, Container, Button, Typography } from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { getAirportByIata, getAirportByIcao } from 'airport-data-js';
import { Airport } from '../../types';
import AirportCard from '../../components/AirportCard';
import { primaryCode as getPrimaryCode } from '../../utils/airportData';

interface PageProps {
    params: Promise<{ code: string }>;
}

// Alphanumeric: ~4,000 ICAO-style idents contain digits (K1F0, 89NY), as does IATA YR6.
const CODE_PATTERN = /^[A-Za-z0-9]{3,4}$/;

// ~18,771 airports × (HTML + RSC) is too many files to prerender into a static-assets
// deploy, so pages render on demand and the Workers Cache CDN adapter (vite.config.ts)
// keeps each rendered page at the edge. Airport data only changes when airport-data-js is
// bumped and redeployed, and a deploy starts with a fresh cache.
export const revalidate = 2592000; // 30 days

// cache(): generateMetadata and the page both need the airport; look it up once per request.
const resolveAirport = cache(async (rawCode: string): Promise<Airport | null> => {
    if (!CODE_PATTERN.test(rawCode)) return null;
    const code = rawCode.toUpperCase();
    try {
        const res = code.length === 3 ? await getAirportByIata(code) : await getAirportByIcao(code);
        return res[0] ?? null;
    } catch {
        return null;
    }
});

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const { code } = await params;
    const airport = await resolveAirport(code);

    if (!airport) {
        return { title: 'Airport Not Found' };
    }

    // Prefer IATA as the canonical code/URL when an airport has both — avoids indexing
    // the same airport twice under /MAA and /VOMM as separate, duplicate-content pages.
    const primaryCode = getPrimaryCode(airport);
    const codesLabel = [
        airport.iata ? `IATA: ${airport.iata}` : null,
        airport.icao ? `ICAO: ${airport.icao}` : null,
    ].filter(Boolean).join(', ');

    const title = `${primaryCode} – ${airport.airport}`;
    const place = [airport.city, airport.country_code].filter(Boolean).join(', ');
    const description = `${airport.airport} (${codesLabel}) in ${place}. ${(airport.type || '').replace(/_/g, ' ')}${airport.elevation_ft != null ? `, elevation ${airport.elevation_ft} ft` : ''}. Timezone: ${airport.time || 'N/A'}. Coordinates: ${Number(airport.latitude).toFixed(4)}, ${Number(airport.longitude).toFixed(4)}.`;

    return {
        title,
        description,
        alternates: { canonical: `/${primaryCode}` },
        openGraph: {
            title: `${title} | Airport Data`,
            description,
            url: `/${primaryCode}`,
        },
        twitter: {
            card: 'summary',
            title: `${title} | Airport Data`,
            description,
        },
    };
}

export default async function AirportCodePage({ params }: PageProps) {
    const { code } = await params;
    const airport = await resolveAirport(code);

    if (!airport) {
        notFound();
    }

    // One URL per airport: /VOMM and /maa both 308 to /MAA, so crawlers only pay for one
    // render (the canonical tag alone dedupes search results but not crawl cost).
    const primaryCode = getPrimaryCode(airport);
    if (code !== primaryCode) {
        permanentRedirect(`/${primaryCode}`);
    }

    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Airport',
        name: airport.airport,
        ...(airport.iata ? { iataCode: airport.iata } : {}),
        ...(airport.icao ? { icaoCode: airport.icao } : {}),
        address: {
            '@type': 'PostalAddress',
            addressCountry: airport.country_code,
        },
        geo: {
            '@type': 'GeoCoordinates',
            latitude: Number(airport.latitude),
            longitude: Number(airport.longitude),
        },
        ...(airport.website ? { url: airport.website } : {}),
        ...(airport.wikipedia ? { sameAs: airport.wikipedia } : {}),
    };

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', py: { xs: 4, sm: 6 } }}>
            {/* JSON.stringify-encoded structured data; '<' is escaped so no dataset string can close the tag */}
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
            />
            <Container maxWidth="sm">
                <Button component={Link} href="/" startIcon={<ArrowBackIcon />} sx={{ mb: 3 }}>
                    Back to Search
                </Button>
                <Typography variant="h4" component="h1" gutterBottom sx={{ fontWeight: 800 }}>
                    {airport.airport}
                </Typography>
                <Box sx={{ mb: 3 }}>
                    <AirportCard airport={airport} />
                </Box>
                <Button
                    component={Link}
                    href={`/?q=${encodeURIComponent(primaryCode)}`}
                    variant="outlined"
                >
                    Open in interactive search
                </Button>
            </Container>
        </Box>
    );
}
