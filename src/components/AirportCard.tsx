'use client';

import React from 'react';
import { Card, CardContent, Typography, Box, Chip, Tooltip } from '@mui/material';
import LocationOnIcon from '@mui/icons-material/LocationOn';
import PublicIcon from '@mui/icons-material/Public';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import TerrainIcon from '@mui/icons-material/Terrain';
import StraightIcon from '@mui/icons-material/Straight';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import CancelIcon from '@mui/icons-material/Cancel';

import { Airport, AirportLinks } from '../types';
import { formatFeet, hasScheduledService } from '../utils/airportData';
import ExternalLinks from './ExternalLinks';

interface AirportCardProps {
    airport: Airport;
    extraLinks?: AirportLinks;
    /** Shown as a chip when set (e.g. distance from a Nearby search point). */
    distanceKm?: number;
}

export default React.memo(function AirportCard({ airport, extraLinks, distanceKm }: AirportCardProps) {
    const scheduled = hasScheduledService(airport);
    return (
        <Card sx={(theme) => ({
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
            '&:hover': {
                transform: 'translateY(-4px)',
                boxShadow: '0 12px 24px -8px rgba(0, 0, 0, 0.15)',
                ...theme.applyStyles('dark', {
                    boxShadow: '0 12px 24px -8px rgba(0, 0, 0, 0.6)',
                }),
                borderColor: 'primary.main',
            }
        })}>
            <CardContent sx={{ flexGrow: 1, p: 3 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2 }}>
                    <Box>
                        <Typography variant="h6" component="h2" sx={{
                            lineHeight: 1.2,
                            mb: 1,
                            fontWeight: 700
                        }}>
                            {airport.airport}
                        </Typography>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary' }}>
                            <LocationOnIcon fontSize="small" sx={{ fontSize: '1rem' }} />
                            <Typography variant="body2">{[airport.city, airport.country_code].filter(Boolean).join(', ')}</Typography>
                        </Box>
                    </Box>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-end' }}>
                        <Chip
                            label={airport.iata || 'N/A'}
                            color="primary"
                            size="small"
                            sx={{ fontWeight: 700, borderRadius: '6px', minWidth: 50 }}
                        />
                        <Chip
                            label={airport.icao || 'N/A'}
                            variant="outlined"
                            size="small"
                            sx={{ fontWeight: 600, borderRadius: '6px', minWidth: 50, borderColor: 'divider' }}
                        />
                    </Box>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, mb: 3, flexWrap: 'wrap' }}>
                    {distanceKm != null && (
                        <Chip
                            label={`${distanceKm < 10 ? distanceKm.toFixed(1) : Math.round(distanceKm)} km away`}
                            size="small"
                            color="secondary"
                            sx={{ borderRadius: '8px', fontWeight: 600 }}
                        />
                    )}
                    <Chip
                        icon={<PublicIcon sx={{ fontSize: '1rem !important' }} />}
                        label={airport.continent}
                        size="small"
                        sx={{ bgcolor: 'action.hover', borderRadius: '8px' }}
                    />
                    <Chip
                        label={airport.type?.replace(/_/g, ' ') || 'Unknown'}
                        size="small"
                        sx={{ bgcolor: 'action.hover', borderRadius: '8px', textTransform: 'capitalize' }}
                    />
                    <Tooltip title={scheduled ? "Has scheduled passenger service" : "No scheduled passenger service"}>
                        <Chip
                            icon={scheduled ? <CheckCircleIcon sx={{ fontSize: '1rem !important' }} /> : <CancelIcon sx={{ fontSize: '1rem !important' }} />}
                            label={scheduled ? 'Scheduled service' : 'No scheduled service'}
                            size="small"
                            color={scheduled ? 'success' : 'default'}
                            variant={scheduled ? 'filled' : 'outlined'}
                            sx={{ borderRadius: '8px' }}
                        />
                    </Tooltip>
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 2 }}>
                    <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <AccessTimeIcon sx={{ fontSize: '0.9rem' }} /> Timezone
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {airport.time || 'N/A'}
                        </Typography>
                    </Box>

                    <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <StraightIcon sx={{ fontSize: '0.9rem', transform: 'rotate(90deg)' }} /> Runway
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {formatFeet(airport.runway_length)}
                        </Typography>
                    </Box>

                    <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <TerrainIcon sx={{ fontSize: '0.9rem' }} /> Elevation
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {formatFeet(airport.elevation_ft)}
                        </Typography>
                    </Box>
                    <Box>
                        <Typography variant="caption" color="text.secondary" sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                            <LocationOnIcon sx={{ fontSize: '0.9rem' }} /> Coordinates
                        </Typography>
                        <Typography variant="body2" sx={{ fontWeight: 500, fontFamily: 'monospace' }}>
                            {Number(airport.latitude).toFixed(2)}, {Number(airport.longitude).toFixed(2)}
                        </Typography>
                    </Box>
                </Box>

                <ExternalLinks airport={airport} extraLinks={extraLinks} />
            </CardContent>
        </Card>
    );
});
