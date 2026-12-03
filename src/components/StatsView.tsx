'use client';

import React, { useState } from 'react';
import {
    Paper, Typography, Box, TextField, Button, Grid,
    Card, CardContent, MenuItem, Select, FormControl, InputLabel, LinearProgress
} from '@mui/material';
import BarChartIcon from '@mui/icons-material/BarChart';
import type { AirportCountryStats, AirportContinentStats } from 'airport-data-js';
import { loadAirportData } from '../utils/airportData';

const typeLabel = (type: string) => type.replace(/_/g, ' ');
const fmt = (n: number) => n.toLocaleString('en-US');

export default function StatsView() {
    const [mode, setMode] = useState<'country' | 'continent'>('country');
    const [input, setInput] = useState('');
    const [stats, setStats] = useState<AirportCountryStats | AirportContinentStats | null>(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleFetchStats = async () => {
        setError('');
        setStats(null);
        if (input.length !== 2) {
            setError(`${mode === 'country' ? 'Country' : 'Continent'} code must be 2 letters`);
            return;
        }
        setLoading(true);
        try {
            const lib = await loadAirportData();
            const code = input.toUpperCase();
            const result = mode === 'country'
                ? await lib.getAirportStatsByCountry(code)
                : await lib.getAirportStatsByContinent(code);
            if (result.total === 0) {
                setError(`No airports found for ${mode} code "${code}".`);
            } else {
                setStats(result);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to fetch statistics');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Box>
            <Typography variant="h5" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                <BarChartIcon color="primary" /> Airport Statistics
            </Typography>

            <Paper sx={{ p: 3, mb: 3, borderRadius: 3 }}>
                <Grid container spacing={2} sx={{ alignItems: 'center' }}>
                    <Grid size={{ xs: 12, sm: 3 }}>
                        <FormControl fullWidth size="small">
                            <InputLabel>Mode</InputLabel>
                            <Select
                                value={mode}
                                label="Mode"
                                onChange={(e) => setMode(e.target.value as 'country' | 'continent')}
                            >
                                <MenuItem value="country">By Country</MenuItem>
                                <MenuItem value="continent">By Continent</MenuItem>
                            </Select>
                        </FormControl>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 4 }}>
                        <TextField
                            fullWidth
                            size="small"
                            label={mode === 'country' ? "Country Code (e.g. US)" : "Continent Code (e.g. NA)"}
                            value={input}
                            onChange={(e) => setInput(e.target.value.toUpperCase())}
                            onKeyDown={(e) => { if (e.key === 'Enter' && input) handleFetchStats(); }}
                            slotProps={{ htmlInput: { maxLength: 2 } }}
                        />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 2 }}>
                        <Button variant="contained" onClick={handleFetchStats} disabled={!input || loading}>
                            {loading ? 'Analyzing…' : 'Analyze'}
                        </Button>
                    </Grid>
                </Grid>

                {error && (
                    <Typography color="error" sx={{ mt: 2 }}>{error}</Typography>
                )}
            </Paper>

            {stats && (
                <Grid container spacing={3}>
                    <Grid size={{ xs: 12, sm: 6, md: 3 }}>
                        <Card sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', height: '100%' }}>
                            <CardContent>
                                <Typography variant="h4" sx={{ fontWeight: 800 }}>{fmt(stats.total)}</Typography>
                                <Typography variant="subtitle2" sx={{ opacity: 0.8 }}>Total airports</Typography>
                            </CardContent>
                        </Card>
                    </Grid>
                    {'withScheduledService' in stats && (
                        <>
                            <StatCard label="With scheduled service" value={fmt(stats.withScheduledService)} />
                            <StatCard label="Average runway length" value={`${fmt(stats.averageRunwayLength)} ft`} />
                            <StatCard label="Average elevation" value={`${fmt(stats.averageElevation)} ft`} />
                        </>
                    )}
                    <Grid size={{ xs: 12, md: 6 }}>
                        <BreakdownCard
                            title="By type"
                            entries={Object.entries(stats.byType).map(([k, v]) => [typeLabel(k), v])}
                        />
                    </Grid>
                    {'byCountry' in stats && (
                        <Grid size={{ xs: 12, md: 6 }}>
                            <BreakdownCard title="By country (top 10)" entries={Object.entries(stats.byCountry).slice(0, 10)} />
                        </Grid>
                    )}
                    {'timezones' in stats && stats.timezones.length > 0 && (
                        <Grid size={{ xs: 12, md: 6 }}>
                            <Card sx={{ height: '100%' }}>
                                <CardContent>
                                    <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 700 }}>
                                        Timezones ({stats.timezones.length})
                                    </Typography>
                                    <Typography variant="body2" color="text.secondary">
                                        {stats.timezones.join(', ')}
                                    </Typography>
                                </CardContent>
                            </Card>
                        </Grid>
                    )}
                </Grid>
            )}
        </Box>
    );
}

function StatCard({ label, value }: { label: string; value: string }) {
    return (
        <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Card sx={{ height: '100%' }}>
                <CardContent>
                    <Typography variant="h4" color="primary" sx={{ fontWeight: 800 }}>{value}</Typography>
                    <Typography variant="subtitle2" color="text.secondary">{label}</Typography>
                </CardContent>
            </Card>
        </Grid>
    );
}

function BreakdownCard({ title, entries }: { title: string; entries: [string, number][] }) {
    const sorted = [...entries].sort((a, b) => b[1] - a[1]);
    const max = sorted[0]?.[1] || 1;
    return (
        <Card sx={{ height: '100%' }}>
            <CardContent>
                <Typography variant="subtitle1" gutterBottom sx={{ fontWeight: 700 }}>{title}</Typography>
                {sorted.map(([label, count]) => (
                    <Box key={label} sx={{ mb: 1 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="body2" sx={{ textTransform: 'capitalize' }}>{label}</Typography>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{fmt(count)}</Typography>
                        </Box>
                        <LinearProgress variant="determinate" value={(count / max) * 100} sx={{ height: 6, borderRadius: 3 }} />
                    </Box>
                ))}
            </CardContent>
        </Card>
    );
}
