import HomeClient from './HomeClient';

// Server wrapper so the route can export segment config (a 'use client' page can't).
// The HTML doesn't depend on the query string (HomeClient reads ?q= from window.location
// after hydration), so one cached copy serves every /?q=… URL. Airport data only changes
// when airport-data-js is bumped and redeployed, and a deploy starts with a fresh cache.
export const revalidate = 2592000; // 30 days

export default function Page() {
    return <HomeClient />;
}
