# TODO

Open items only; remove an item once it's done.

## Workers CPU: cache the airport pages

Dec 2026 audit: the Cloudflare account used 28.8M of 30M included CPU-ms by day 23 of the billing
period. `airports-frontend` was **~55% of it**, at ~99 ms average CPU per request (p99 ~600 ms),
because every request server-renders `/[code]` again. ~86% of that CPU was **verified bots**:
SemrushBot alone was about half (avg 264 ms/page), then Applebot, DataForSeoBot and
facebookexternalhit. Verified bots stay allowed for SEO, so the fix is making their hits cheap.
(Unverified bots: the zone now blocks score-1 bots and challenges empty-JA4 clients on
`airportdata.dev` only, added Dec 2 2026. `data.airportdata.dev` is excluded so library downloads
are unaffected.)

- [ ] **Verify edge ISR in production after the next deploy.** Wired up in code: vinext 1.4.7 +
      `workersCacheCdnAdapter()` in `vite.config.ts`, `revalidate = 2592000` on `/` and `/[code]`
      (the build lists both as `◐ ISR`). Pages only get a public cache policy once the staged
      deploy's cacheability manifest exists, so deploy with `npm run deploy`
      (`vinext-cloudflare deploy --warm-cache`); a plain `wrangler deploy` of `dist/` serves
      everything `no-store`. Check: second `curl -sI https://airportdata.dev/MAA` from the same
      colo is a cache hit and no longer shows in Workers invocations; avg CPU/request drops.
      - Prerendering top airports via `generateStaticParams` is now just deploy-time warming into
        Workers Cache (no static-asset file limit), but it only fills the colo the deploy warms
        through. Only worth adding if first-hit renders still dominate after the above.
- [ ] **Sitemap `revalidate` is likely a no-op.** `src/app/sitemap.ts` sets `revalidate = 86400`,
      but without a cache adapter configured vinext has nowhere to store it, so each sitemap fetch
      scans all ~18,771 records. The ISR adapter above fixes this too; verify with Workers observability.
- [ ] **Check the cold-start cost of `airport-data-js`.** `getAirportByIata` loads the whole dataset;
      if most of the ~99 ms is loading/parsing that per isolate rather than React rendering, look at
      a lighter lookup path (per-code index) in the library.
      4.1's `airport-data-js/lite` (~540 KB) isn't a drop-in for the server: it drops the ~8,500
      airports without an IATA code and the website/Wikipedia/tracker URLs these pages render.

### Library compatibility

None of this touches the `airport-data-js` npm package or its consumers: the caching and redirects
only change how this website's HTML is served, and the WAF rules apply to `airportdata.dev`
(the website), not `data.airportdata.dev` or npm/jsDelivr downloads. If a library feature ever
starts fetching from `airportdata.dev` itself (not `data.`), add it to the WAF rule's host exclusion.
