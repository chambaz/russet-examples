# Russet examples

Standalone [Laravel Rust](https://github.com/laravel/rust-framework) applications built with [Russet](https://github.com/chambaz/russet). Each includes source data, lockfiles and integration tests.

<a href="sidereal/"><img src="sidereal/preview.jpg" width="49%" alt="Sidereal star atlas and sky chart"></a>
<a href="dayline/"><img src="dayline/preview.jpg" width="49%" alt="Dayline subway planner with Times Square to South Ferry selected"></a>
<a href="monochrome/"><img src="monochrome/preview.jpg" width="49%" alt="Monochrome photography magazine"></a>
<a href="mise/"><img src="mise/preview.jpg" width="49%" alt="Mise recipe library"></a>

| Example | What to try | What it tests |
| --- | --- | --- |
| [Sidereal](sidereal/) | Explore 2,848 stars, browse 88 constellations and compare monthly sky charts. | Catalog search, computed charts, image processing and a 10,000-article stress test. |
| [Dayline](dayline/) | Find a direct NYC subway ride, compare arrival times and save a departure to your calendar. | Overlapping train routes, 6,241 directional timetables and nearly a million departure options. |
| [Monochrome](monochrome/) | Read an issue and follow a photographer into the archive. | 10,000 records, two feeds and sitemap splitting at 50,000 entries. |
| [Mise](mise/) | Scale a recipe and plan dinner. | Public exports alongside private PostgreSQL data and Laravel routes. |

## Inertia journeys

Each app publishes HTML and navigation JSON for selected public pages. Node
runs only during the build. The three static apps serve files with Caddy.
Mise serves its public files alongside the private Laravel kitchen.

<a href="sidereal/resources/js/"><img src="sidereal/journey.jpg" width="49%" alt="Rigel in the comparison list while reading about Betelgeuse"></a>
<a href="dayline/resources/js/"><img src="dayline/journey.jpg" width="49%" alt="Grand Central to Flushing departures with time and sort controls"></a>
<a href="monochrome/resources/js/"><img src="monochrome/journey.jpg" width="49%" alt="Where the mountain ends, a photo essay with a reading control"></a>
<a href="mise/resources/js/"><img src="mise/preview.jpg" width="49%" alt="Mise recipe search"></a>

## Russet 0.3 authoring

The examples exercise source-aware Markdown links, aliases and adjacent-entry navigation alongside direct Laravel route export and static Inertia navigation. Mise keeps its authenticated, database-backed kitchen out of the public build.

## Run an example

Use Rust 1.99 or later, Node 24 and npm 11. The apps pin `russet` and `russet-inertia` to `0.3.0`. They enable only the `images` and `inertia` Cargo features. For [Monochrome](monochrome/), first run `python3 scripts/archive.py` in the app directory.

```sh
git clone https://github.com/chambaz/russet-examples.git
cd russet-examples/dayline  # or russet-examples/sidereal
cp .env.example .env
npm ci
npm run export
cargo run --release --locked -- russet:serve --port 8080
```

Open <http://127.0.0.1:8080/>. To publish, set `APP_URL` in `.env`, rebuild and serve `_site/` at that URL. Each app supports a path prefix.

## Verify the examples

Run `npm run typecheck` in any app to check the React code. `npm test` runs
the same strict TypeScript checks before building the site.

For Mise, follow its [database setup](mise/README.md) and export `TEST_DATABASE_URL` for a disposable PostgreSQL instance before running the loop.

GitHub Actions runs the stress suites on pull requests and pushes to `main`. To time a check with a renderer, use `npm run render -- cargo run --release --locked -- russet:check --timings` from an app directory. Add `--seo --json` to audit indexable pages.

From the repository root, with Python 3.10+, Node.js 24 and Chromium:

```sh
export CHROMIUM_PATH=/usr/bin/chromium
for app in sidereal dayline monochrome mise; do
  (
    set -e
    cd "$app"
    cargo fmt --check
    cargo clippy --locked --all-targets -- -D warnings
    cargo test --locked
    npm ci
    npm test -- --stress
  ) || break
done
```

For Playwright’s bundled Chromium, omit `CHROMIUM_PATH` and run `npx playwright install chromium` after `npm ci`. The suites build in temporary directories. See each example’s README for its data sources and checks.
