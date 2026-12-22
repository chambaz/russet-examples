# Dayline

Build the public pages with Node 24 (npm 11.10 or newer) and Rust 1.99.
Set `APP_URL` before the export.
The build starts one local Inertia renderer on port 13714 and stops it before
deployment. Use `npm test -- --stress` for the full publishing checks.

[Live planner](https://dayline.russet.site/) · Railway root `/dayline` · health check `GET /`.

Station, timetable and train pages use Inertia. The timetable keeps the departure time and sort order when you visit a run and go back. The initial HTML contains all departures.

Dayline is a direct-ride planner for the New York City subway. It uses the MTA base timetable for **Wednesday, December 16, 2026**, on the 1, 2, 3, 7 and 7 Express (7X). It has no live updates, transfer routing or short-term service changes.

## Run locally

From `dayline/`, with Rust 1.99 or later:

```sh
cp .env.example .env
npm ci
npm run export
cargo run --release --locked -- russet:serve --port 8080
```

Try [Grand Central to Flushing](http://127.0.0.1:8080/ride/723/701/). Sort by arrival to compare local and express trains. Select a departure to see the boarding and exit stops, or download a calendar event. Select Dec 17 and 00:00 to see trains that continue past midnight.

Use [Stations](http://127.0.0.1:8080/stations/) to browse without JavaScript. Every timetable contains the full list of departures in HTML. Filtering, saved rides, stop diagrams, calendar downloads and search run in the browser.

Set `APP_URL` before publishing. For example, `https://example.org/nyc` mounts the contents of `_site/` at `/nyc/`. Use `npm run render -- cargo run --release --locked -- russet:build --drafts` and `russet:serve --drafts` for a separate preview.

## Write a walk

Run `cargo run --release --locked -- russet:make guides "Evening walk"`.
The [stub](resources/stubs/russet/guides.md) supplies the fields required by [Walk](src/publishing.rs). Change the station and its link together. Link to a nearby guide by filename, as in [Midtown](content/guides/midtown.md). Russet resolves its published URL. The [guide template](resources/views/guide.html) adds the adjacent walks in collection order.

## How the site fits together

- `src/network.rs` loads `timetable.json` into the Laravel container. Each train contributes one ride for every ordered pair of stops it visits. The timetable uses the departure at the first stop and the arrival at the second, so it accounts for dwell time.
- A route provider exports 115 station pages, 1,730 train runs and 6,241 direct timetables. Only the crawler discovers the 115 station CSV files. The search provider adds stations to the same index as walks and rider help.
- `src/lib.rs` registers line pages, redirects, a custom 404, JSON, two Markdown collections, taxonomies, pagination, Atom and RSS. Templates combine TOML, JSON and YAML data with fingerprinted assets and resized public and bundled photos.
- `src/publishing.rs` resolves the same `Network` as the providers, checks walk metadata against station IDs, verifies staged CSV files and writes `publication.json`. The tasks declare `modifies_html() = false` so Russet can reuse links from rendering.
- Both the planner and search read `site.base_path` from the shared layout. Russet validates all search destinations and rejects duplicate URLs.

## Verification

Follow the [repository setup](../README.md#verify-the-examples) or run `npm ci` and `npm test` here with Chromium available. The suite compares all 997,716 rendered ride options and the station boards with the source calls. It checks canonical URLs, titles, search, feeds, draft isolation and failed builds. Playwright checks desktop and mobile at `/` and `/nyc/`, plus a timetable without JavaScript.

`npm test -- --stress` also breaks a stop link, checks the SEO report and compares every output file from serial and concurrent builds. To inspect the phase timings separately, run `npm run render -- cargo run --release --locked -- russet:check --timings`. Add `--seo` to audit metadata, or use `--json` for a machine-readable report.

## Sources

`timetable.json` is a subset of [MTA New York City Transit static GTFS](https://www.mta.info/developers), feed version `20261028-fall-2026-pick-with-long-term-supplements`. The [base subway ZIP](https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip) changes over time. Use the committed subset to build this edition. To reproduce it from the matching archive:

```sh
python3 scripts/import_gtfs.py /path/to/gtfs_subway.zip
```

The importer applies calendar exceptions and groups platforms by parent station. Different IDs with the same name stay separate. Run numbers are local to this edition. Hours above 23 belong to the next calendar date. The snapshot excludes trips assigned to the previous service day. To change the date, update the importer, Rust date check, templates, browser calendar code and test fixtures together.

The stop diagrams connect station coordinates with straight lines. Dayline is independent of the MTA. Check [MTA service status](https://www.mta.info/) before traveling.

Photos are resized copies from [Unsplash](https://unsplash.com/license):
[Midtown](https://images.unsplash.com/photo-1519501025264-65ba15a82390),
[Liberty](https://images.unsplash.com/photo-1485738422979-f5c462d49f74),
[bridge](https://images.unsplash.com/photo-1522083165195-3424ed129620),
[Flatiron](https://images.unsplash.com/photo-1480714378408-67cf0d13bc1b),
[waterfront](https://images.unsplash.com/photo-1518235506717-e1ed3306a89b),
[Empire State Building](https://images.unsplash.com/photo-1555109307-f7d9da25c244)
and [stage](https://images.unsplash.com/photo-1533106958148-daaeab8b83fe).
