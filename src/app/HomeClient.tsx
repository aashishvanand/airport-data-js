'use client'

import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { useTheme } from '@mui/material/styles';
import {
  AppBar,
  Toolbar,
  Typography,
  Container,
  Box,
  IconButton,
  Grid,
  Alert,
  Tabs,
  Tab,
  Fade,
  CircularProgress
} from '@mui/material';
import FlightIcon from '@mui/icons-material/Flight';
import Brightness4Icon from '@mui/icons-material/Brightness4';
import Brightness7Icon from '@mui/icons-material/Brightness7';
import SearchIcon from '@mui/icons-material/Search';
import BarChartIcon from '@mui/icons-material/BarChart';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import ConnectingAirportsIcon from '@mui/icons-material/ConnectingAirports';
import NearMeIcon from '@mui/icons-material/NearMe';
import VerifiedUserIcon from '@mui/icons-material/VerifiedUser';
import RouteIcon from '@mui/icons-material/Route';
import LibraryBooksIcon from '@mui/icons-material/LibraryBooks';
import dynamic from 'next/dynamic';

import { useColorMode } from './providers';
import { Airport, AirportLinks, SearchType } from '../types';
import { loadAirportData, airportKey, primaryCode } from '../utils/airportData';

// Eagerly loaded components (needed on first tab)
import SearchBar from '../components/SearchBar';
import AirportCard from '../components/AirportCard';

// Map must be dynamically imported with ssr:false because leaflet references
// `window` at module evaluation time, which crashes in Cloudflare Workers.
const MapComponent = dynamic(() => import('../components/Map'), {
  ssr: false,
  loading: () => <Box sx={{ height: 400, bgcolor: 'background.paper', borderRadius: 4 }} />
});

// Lazy-loaded tab components (only loaded when the user switches to them)
const StatsView = dynamic(() => import('../components/StatsView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});
const LargestAirportsView = dynamic(() => import('../components/LargestAirportsView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});
const DistanceView = dynamic(() => import('../components/DistanceView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});
const NearbyView = dynamic(() => import('../components/NearbyView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});
const ValidationView = dynamic(() => import('../components/ValidationView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});
const MultiCityTripView = dynamic(() => import('../components/MultiCityTripView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});
const LibrariesView = dynamic(() => import('../components/LibrariesView'), {
  loading: () => <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
});

// The dataset is loaded on first use (see lib/airportData), not in the initial bundle.
async function runSearch(type: SearchType, query: string): Promise<Airport[]> {
  const lib = await loadAirportData();
  switch (type) {
    case 'iata': return lib.getAirportByIata(query);
    case 'icao': return lib.getAirportByIcao(query);
    // Ranked, city-aware and typo-tolerant: "New York" finds JFK, EWR and LGA.
    case 'name': return lib.search(query, { limit: 50 });
    case 'country': return lib.getAirportByCountryCode(query);
    case 'continent': return lib.getAirportByContinent(query);
    case 'type': return lib.getAirportsByType(query);
    case 'timezone': return lib.getAirportsByTimezone(query);
  }
}

const validationPatterns: Record<string, RegExp> = {
  iata: /^[A-Z]{3}$/,
  // ~4,000 ICAO-style idents in the dataset contain digits (K1F0, 89NY).
  icao: /^[A-Z0-9]{4}$/,
  name: /^.{2,}$/,
  country: /^[A-Z]{2}$/,
  continent: /^[A-Z]{2}$/,
  type: /^.+$/,
  timezone: /^.+$/
};

export default function HomeClient() {
  const [activeTab, setActiveTab] = useState(0);
  const [results, setResults] = useState<Airport[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [links, setLinks] = useState<AirportLinks>({});

  const theme = useTheme();
  const colorMode = useColorMode();

  // Caches to avoid redundant network requests
  const searchCache = useRef(new Map<string, Airport[]>());
  const linksCache = useRef(new Map<string, AirportLinks>());

  const handleSearch = useCallback(async (type: SearchType, query: string) => {
    setLoading(true);
    setError('');

    try {
      // Check search cache first
      const cacheKey = `${type}:${query}`;
      let validAirports: Airport[];

      if (searchCache.current.has(cacheKey)) {
        validAirports = searchCache.current.get(cacheKey)!;
      } else {
        const airports = await runSearch(type, query);
        validAirports = airports.filter(a => a.airport);
        if (validAirports.length > 0) {
          searchCache.current.set(cacheKey, validAirports);
        }
      }

      if (validAirports.length > 0) {
        setResults(validAirports);

        // Get external links for the first airport if single result
        if (validAirports.length === 1 && primaryCode(validAirports[0])) {
          const linkKey = primaryCode(validAirports[0]);
          if (linksCache.current.has(linkKey)) {
            setLinks(linksCache.current.get(linkKey)!);
          } else {
            try {
              const airportLinks = await (await loadAirportData()).getAirportLinks(linkKey);
              const resolved = airportLinks || {};
              linksCache.current.set(linkKey, resolved);
              setLinks(resolved);
            } catch (err) {
              if (process.env.NODE_ENV === 'development') console.error('Failed to fetch links:', err);
            }
          }
        } else {
          setLinks({});
        }
        setError('');
      } else {
        setResults([]);
        setError(`No airports found for ${type}: ${query}`);
      }
    } catch (err) {
      if (process.env.NODE_ENV === 'development') console.error(err);
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('An error occurred while fetching data.');
      }
      setResults([]);
    } finally {
      setLoading(false);
    }
  }, []);

  const isValidInput = useCallback((type: SearchType, query: string): boolean => {
    if (!query) return false;
    return validationPatterns[type]?.test(query) || false;
  }, []);

  const handleTabChange = useCallback((_: React.SyntheticEvent, v: number) => {
    setActiveTab(v);
  }, []);

  // Deep-link support: /?q=MAA (or a 4-letter ICAO code) pre-fills and runs a search,
  // e.g. from the "Open in interactive search" link on an airport's /[code] page.
  const initialQuery = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('q')?.toUpperCase() ?? '';
  }, []);
  const initialSearchType: SearchType = initialQuery.length === 4 ? 'icao' : 'iata';

  useEffect(() => {
    if (initialQuery && isValidInput(initialSearchType, initialQuery)) {
      handleSearch(initialSearchType, initialQuery);
      return;
    }
    // Start fetching the dataset as soon as the visitor engages, so the first search is
    // instant without making every page view (and every crawler) download ~1 MB up front.
    const events = ['pointerdown', 'keydown', 'focusin'] as const;
    const prefetch = () => {
      events.forEach(e => window.removeEventListener(e, prefetch));
      loadAirportData().catch(() => { /* retried by the next real call */ });
    };
    events.forEach(e => window.addEventListener(e, prefetch, { once: true, passive: true }));
    return () => events.forEach(e => window.removeEventListener(e, prefetch));
    // Intentionally run once on mount only — this seeds state from the URL a user
    // arrived with, not something that should re-trigger as they interact with the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Only the displayed slice is ever rendered (cards or map markers), so derive
  // everything from it instead of the full (potentially huge) results array.
  const displayedResults = useMemo(() => results.slice(0, 20), [results]);

  const hasCoordinates = useMemo(() => displayedResults.some(a => Number.isFinite(a.latitude) && Number.isFinite(a.longitude)), [displayedResults]);

  const mapCenter = useMemo<[number, number]>(() => {
    if (displayedResults.length > 0 && Number.isFinite(displayedResults[0].latitude) && Number.isFinite(displayedResults[0].longitude)) {
      return [displayedResults[0].latitude, displayedResults[0].longitude];
    }
    return [20, 0];
  }, [displayedResults]);

  const mapZoom = useMemo(() => results.length === 1 ? 12 : 3, [results.length]);

  const renderTabContent = () => {
    switch (activeTab) {
      case 0: // Search
        return (
          <Fade in={activeTab === 0}>
            <Box>
              <SearchBar
                onSearch={handleSearch}
                loading={loading}
                isValid={isValidInput}
                initialType={initialSearchType}
                initialQuery={initialQuery}
              />

              {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

              {results.length > 0 && (
                <Box sx={{ mb: 4 }}>
                  {/* Show map for first few results to avoid clutter */}
                  {hasCoordinates && (
                    <Box sx={{ mb: 4 }}>
                      <MapComponent
                        center={mapCenter}
                        zoom={mapZoom}
                        markers={displayedResults}
                      />
                    </Box>
                  )}

                  <Typography variant="h6" gutterBottom color="text.secondary">
                    Found {results.length.toLocaleString('en-US')} {results.length === 1 ? 'result' : 'results'}
                  </Typography>

                  <Grid container spacing={3}>
                    {displayedResults.map((airport, index) => (
                      <Grid size={{ xs: 12, md: 6, lg: 4 }} key={`${airportKey(airport)}-${index}`}>
                        <AirportCard
                          airport={airport}
                          extraLinks={results.length === 1 ? links : undefined}
                        />
                      </Grid>
                    ))}
                  </Grid>
                  {results.length > 20 && (
                    <Alert severity="info" sx={{ mt: 2 }}>Showing the first 20 of {results.length.toLocaleString('en-US')} results. Narrow the search to see others.</Alert>
                  )}
                </Box>
              )}
            </Box>
          </Fade>
        );
      case 1: return <StatsView />;
      case 2: return <LargestAirportsView />;
      case 3: return <DistanceView />;
      case 4: return <NearbyView />;
      case 5: return <ValidationView />;
      case 6: return <MultiCityTripView />;
      case 7: return <LibrariesView />;
      default: return null;
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppBar position="sticky" color="default" sx={(theme) => ({
        backdropFilter: 'blur(20px)',
        backgroundColor: 'rgba(255, 255, 255, 0.7)',
        ...theme.applyStyles('dark', {
          backgroundColor: 'rgba(15, 23, 42, 0.7)',
        }),
        borderBottom: '1px solid',
        borderColor: 'divider',
        boxShadow: 'none'
      })}>
        <Container maxWidth="xl">
          <Toolbar disableGutters>
            <FlightIcon sx={{ mr: 2, color: 'primary.main', fontSize: 32 }} />
            <Typography variant="h5" component="h1" sx={{ flexGrow: 1, fontWeight: 800, background: `-webkit-linear-gradient(45deg, ${theme.palette.primary.main}, ${theme.palette.secondary.main})`, WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Airport Data
            </Typography>
            <IconButton
              sx={{ ml: 1 }}
              onClick={colorMode.toggleColorMode}
              color="inherit"
              aria-label={colorMode.mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {colorMode.mode === 'dark' ? <Brightness7Icon /> : <Brightness4Icon />}
            </IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      <Box sx={{ bgcolor: 'background.default', flexGrow: 1, pb: 8 }}>
        {/* Navigation Tabs */}
        <Box sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
          <Container maxWidth="xl">
            <Tabs
              value={activeTab}
              onChange={handleTabChange}
              variant="scrollable"
              scrollButtons="auto"
              textColor="primary"
              indicatorColor="primary"
            >
              <Tab label="Search" icon={<SearchIcon />} iconPosition="start" />
              <Tab label="Statistics" icon={<BarChartIcon />} iconPosition="start" />
              <Tab label="Top Airports" icon={<EmojiEventsIcon />} iconPosition="start" />
              <Tab label="Distance" icon={<ConnectingAirportsIcon />} iconPosition="start" />
              <Tab label="Nearby" icon={<NearMeIcon />} iconPosition="start" />
              <Tab label="Validation" icon={<VerifiedUserIcon />} iconPosition="start" />
              <Tab label="Multi-City" icon={<RouteIcon />} iconPosition="start" />
              <Tab label="Libraries" icon={<LibraryBooksIcon />} iconPosition="start" />
            </Tabs>
          </Container>
        </Box>

        {/* Main Content Area */}
        <Container maxWidth="xl" sx={{ mt: 4 }}>
          {renderTabContent()}
        </Container>
      </Box>
    </Box>
  );
}
