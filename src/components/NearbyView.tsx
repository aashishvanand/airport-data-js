'use client';

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { Paper, Typography, Box, TextField, Button, Grid, Slider, Alert } from '@mui/material';
import NearMeIcon from '@mui/icons-material/NearMe';
import { AirportWithDistance } from '../types';
import { airportKey, loadAirportData } from '../utils/airportData';
import dynamic from 'next/dynamic';
import AirportCard from './AirportCard';

// Map must be dynamically imported with ssr:false because leaflet references
// `window` at module evaluation time, which crashes in Cloudflare Workers.
const MapComponent = dynamic(() => import('./Map'), {
    ssr: false,
    loading: () => <Box sx={{ height: 400, bgcolor: 'background.paper', borderRadius: 4 }} />
});

export default function NearbyView() {
    // Kept as strings so the fields can be cleared/edited freely; parsed on search.
    const [latInput, setLatInput] = useState('1.3521'); // Singapore
    const [lonInput, setLonInput] = useState('103.8198');
    const [radius, setRadius] = useState<number>(50);
    const [airports, setAirports] = useState<AirportWithDistance[]>([]);
    const [loading, setLoading] = useState(false);
    const [searched, setSearched] = useState(false);
    const [locationError, setLocationError] = useState('');

    const lat = Number.parseFloat(latInput);
    const lon = Number.parseFloat(lonInput);
    const latValid = Number.isFinite(lat) && lat >= -90 && lat <= 90;
    const lonValid = Number.isFinite(lon) && lon >= -180 && lon <= 180;

    // Track mounted state to prevent state updates after unmount
    const mountedRef = useRef(true);
    useEffect(() => {
        return () => { mountedRef.current = false; };
    }, []);

    const handleSearch = async () => {
        if (!latValid || !lonValid) return;
        setLoading(true);
        setSearched(true);
        try {
            const lib = await loadAirportData();
            const results = await lib.findNearbyAirports(lat, lon, radius);
            if (mountedRef.current) {
                setAirports(results || []);
                setSearchCenter([lat, lon]);
            }
        } catch (err) {
            if (process.env.NODE_ENV === 'development') console.error(err);
            if (mountedRef.current) setAirports([]);
        } finally {
            if (mountedRef.current) setLoading(false);
        }
    };

    const getUserLocation = useCallback(() => {
        setLocationError('');
        if (!navigator.geolocation) {
            setLocationError('Location is not available in this browser.');
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (position) => {
                if (mountedRef.current) {
                    setLatInput(position.coords.latitude.toFixed(4));
                    setLonInput(position.coords.longitude.toFixed(4));
                }
            },
            (error) => {
                if (mountedRef.current) {
                    setLocationError(error.code === error.PERMISSION_DENIED
                        ? 'Location permission was denied. Enter coordinates instead.'
                        : 'Could not get your location. Enter coordinates instead.');
                }
            },
            { timeout: 10000 }
        );
    }, []);

    // The map follows the coordinates the last search used, not the half-typed inputs.
    const [searchCenter, setSearchCenter] = useState<[number, number]>([1.3521, 103.8198]);
    const center = useMemo<[number, number]>(() => searchCenter, [searchCenter]);

    return (
        <Box>
            <Typography variant="h5" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <NearMeIcon color="secondary" /> Nearby Airports
            </Typography>

            <Paper sx={{ p: 3, mb: 3, borderRadius: 3 }}>
                <Box sx={{ mb: 3 }}>
                    <Button variant="outlined" startIcon={<NearMeIcon />} onClick={getUserLocation} sx={{ mb: 2 }}>
                        Use My Location
                    </Button>
                    {locationError && <Alert severity="warning" sx={{ mb: 2 }}>{locationError}</Alert>}
                    <Grid container spacing={2}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField
                                fullWidth
                                label="Latitude"
                                type="number"
                                value={latInput}
                                onChange={(e) => setLatInput(e.target.value)}
                                error={!latValid}
                                helperText={latValid ? ' ' : 'Between -90 and 90'}
                                slotProps={{ htmlInput: { step: 'any', min: -90, max: 90 } }}
                            />
                        </Grid>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <TextField
                                fullWidth
                                label="Longitude"
                                type="number"
                                value={lonInput}
                                onChange={(e) => setLonInput(e.target.value)}
                                error={!lonValid}
                                helperText={lonValid ? ' ' : 'Between -180 and 180'}
                                slotProps={{ htmlInput: { step: 'any', min: -180, max: 180 } }}
                            />
                        </Grid>
                    </Grid>
                </Box>

                <Typography gutterBottom>Search Radius: {radius} km</Typography>
                <Slider
                    value={radius}
                    onChange={(_, val) => setRadius(val as number)}
                    min={10}
                    max={500}
                    valueLabelDisplay="auto"
                    sx={{ mb: 3 }}
                />

                <Button variant="contained" fullWidth size="large" onClick={handleSearch} disabled={loading || !latValid || !lonValid}>
                    {loading ? 'Searching...' : 'Find Airports'}
                </Button>
            </Paper>

            {searched && airports.length > 0 && (
                <Box sx={{ mb: 4 }}>
                    <MapComponent
                        center={center}
                        zoom={9}
                        markers={airports}
                    />
                </Box>
            )}

            {searched && !loading && airports.length > 0 && (
                <Typography variant="h6" gutterBottom color="text.secondary">
                    {airports.length} {airports.length === 1 ? 'airport' : 'airports'} within {radius} km
                </Typography>
            )}

            {searched && !loading && airports.length === 0 && (
                <Alert severity="info" sx={{ mb: 2 }}>No airports found within {radius}km.</Alert>
            )}

            <Grid container spacing={3}>
                {airports.map((airport) => (
                    <Grid size={{ xs: 12, md: 6, lg: 4 }} key={airportKey(airport)}>
                        <AirportCard airport={airport} distanceKm={airport.distance} />
                    </Grid>
                ))}
            </Grid>
        </Box>
    );
}
