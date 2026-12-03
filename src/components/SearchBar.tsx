'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    Paper,
    Tabs,
    Tab,
    Box,
    TextField,
    Autocomplete,
    Typography,
    Button,
    InputAdornment
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import FlightTakeoffIcon from '@mui/icons-material/FlightTakeoff';
import { SearchType, Airport } from '../types';
import { loadAirportData, airportKey, primaryCode } from '../utils/airportData';

interface SearchBarProps {
    onSearch: (type: SearchType, query: string) => void;
    loading: boolean;
    isValid: (type: SearchType, query: string) => boolean;
    initialType?: SearchType;
    initialQuery?: string;
}

export default React.memo(function SearchBar({ onSearch, loading, isValid, initialType, initialQuery }: SearchBarProps) {
    const [searchType, setSearchType] = useState<SearchType>(initialType ?? 'iata');
    const [query, setQuery] = useState(initialQuery ?? '');
    const [suggestions, setSuggestions] = useState<Airport[]>([]);

    // Debounced autocomplete with stale-request cancellation
    useEffect(() => {
        let active = true;

        const fetchSuggestions = async () => {
            if (query.length >= 2 && searchType === 'name') {
                try {
                    const autocompleteSuggestions = await (await loadAirportData()).getAutocompleteSuggestions(query);
                    if (active) setSuggestions(autocompleteSuggestions || []);
                } catch (err) {
                    if (process.env.NODE_ENV === 'development') console.error('Failed to fetch suggestions:', err);
                    if (active) setSuggestions([]);
                }
            } else {
                if (active) setSuggestions([]);
            }
        };

        const timeoutId = setTimeout(fetchSuggestions, 300);
        return () => {
            active = false;
            clearTimeout(timeoutId);
        };
    }, [query, searchType]);

    const handleInputChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
        const value = e.target.value.toUpperCase();
        const maxLengths: Record<string, number> = { iata: 3, icao: 4, country: 2, continent: 2 };
        if (maxLengths[searchType]) {
            setQuery(value.slice(0, maxLengths[searchType]));
        } else {
            setQuery(e.target.value);
        }
    }, [searchType]);

    const getHelperText = (type: SearchType) => {
        switch (type) {
            case 'country': return "ISO 2-letter code (e.g. US, SG)";
            case 'continent': return "ISO 2-letter code (e.g. AS, EU)";
            case 'name': return "Airport or city name (e.g. Heathrow, New York)";
            case 'timezone': return "Format: Area/Location (e.g. Asia/Singapore)";
            case 'type': return "e.g. large_airport, medium_airport";
            default: return "";
        }
    };

    const handleSearchSubmit = useCallback(() => {
        if (isValid(searchType, query)) {
            onSearch(searchType, query);
        }
    }, [isValid, searchType, query, onSearch]);

    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && isValid(searchType, query)) {
            onSearch(searchType, query);
        }
    }, [isValid, searchType, query, onSearch]);

    return (
        <Paper sx={{
            p: 4,
            mb: 3,
            borderRadius: 4,
            position: 'relative',
            overflow: 'hidden',
            border: '1px solid',
            borderColor: 'divider'
        }}>
            <Box sx={{
                position: 'absolute',
                top: -20,
                right: -20,
                opacity: 0.05,
                transform: 'rotate(-15deg)',
                pointerEvents: 'none'
            }}>
                <FlightTakeoffIcon sx={{ fontSize: 200 }} />
            </Box>

            <Typography variant="h5" component="h2" gutterBottom sx={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: 1 }}>
                <SearchIcon color="primary" />
                Find Your Airport
            </Typography>

            <Tabs
                value={searchType}
                onChange={(_, newValue) => setSearchType(newValue)}
                sx={{ mb: 3 }}
                variant="scrollable"
                scrollButtons="auto"
                textColor="primary"
                indicatorColor="primary"
            >
                {['iata', 'icao', 'name', 'country', 'continent', 'type', 'timezone'].map(type => (
                    <Tab key={type} label={type.toUpperCase()} value={type} sx={{ fontWeight: 600 }} />
                ))}
            </Tabs>

            <Box sx={{ display: 'flex', gap: 2, flexDirection: { xs: 'column', sm: 'row' } }}>
                {searchType === 'name' ? (
                    <Autocomplete
                        freeSolo
                        options={suggestions}
                        onChange={(event, newValue) => {
                            if (newValue && typeof newValue !== 'string') {
                                // Picking a suggestion runs the search for that exact airport.
                                const code = primaryCode(newValue);
                                if (code) {
                                    const type: SearchType = newValue.iata ? 'iata' : 'icao';
                                    setSearchType(type);
                                    setQuery(code);
                                    onSearch(type, code);
                                }
                            }
                        }}
                        filterOptions={(options) => options /* already ranked by the library */}
                        getOptionLabel={(option) =>
                            typeof option === 'string' ? option : [primaryCode(option), option.airport].filter(Boolean).join(' - ')
                        }
                        renderOption={({ key: _key, ...props }, option) => (
                            <li {...props} key={airportKey(option)}>
                                <Box>
                                    <Typography variant="body1" sx={{ fontWeight: 600 }}>
                                        {[primaryCode(option), option.airport].filter(Boolean).join(' - ')}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary">
                                        {[option.city, option.country_code].filter(Boolean).join(', ')}
                                    </Typography>
                                </Box>
                            </li>
                        )}
                        inputValue={query}
                        onInputChange={(_, newValue) => setQuery(newValue || '')}
                        sx={{ flexGrow: 1 }}
                        renderInput={(params) => (
                            <TextField
                                {...params}
                                label={`Search by ${searchType.toUpperCase()}`}
                                variant="outlined"
                                fullWidth
                                onKeyDown={handleKeyDown}
                                error={query.length > 0 && !isValid(searchType, query)}
                                helperText={query.length > 0 && !isValid(searchType, query) ? `Invalid format` : getHelperText(searchType)}
                                slotProps={{
                                    ...params.slotProps,
                                    input: {
                                        ...params.slotProps.input,
                                        startAdornment: (
                                            <InputAdornment position="start">
                                                <SearchIcon color="action" />
                                            </InputAdornment>
                                        )
                                    }
                                }}
                            />
                        )}
                    />
                ) : (
                    <TextField
                        fullWidth
                        label={`Enter ${searchType.toUpperCase()}`}
                        variant="outlined"
                        value={query}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                        error={query.length > 0 && !isValid(searchType, query)}
                        helperText={query.length > 0 && !isValid(searchType, query) ? `Invalid format` : getHelperText(searchType)}
                        slotProps={{
                            input: {
                                startAdornment: (
                                    <InputAdornment position="start">
                                        <SearchIcon color="action" />
                                    </InputAdornment>
                                )
                            }
                        }}
                    />
                )}
                <Button
                    variant="contained"
                    onClick={handleSearchSubmit}
                    disabled={loading || !isValid(searchType, query)}
                    size="large"
                    sx={{ minWidth: 140, height: 56 }}
                >
                    {loading ? 'Searching...' : 'Search'}
                </Button>
            </Box>
        </Paper>
    );
});
