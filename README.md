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

## Run an example

Use Rust 1.99 or later. The apps pin Laravel Rust 0.3.0 and Russet 0.1.0-rc.4 at commit `11797d9`. For [Monochrome](monochrome/), first run `python3 scripts/archive.py` in the app directory.

```sh
git clone https://github.com/chambaz/russet-examples.git
cd russet-examples/dayline  # or russet-examples/sidereal
cp .env.example .env
cargo run --release --locked -- russet:build
cargo run --release --locked -- russet:serve --port 8080
```

Open <http://127.0.0.1:8080/>. To publish, set `APP_URL` in `.env`, rebuild and serve `_site/` at that URL. Each app supports a path prefix.

## Verify the examples

For Mise, follow its [database setup](mise/README.md) and export `TEST_DATABASE_URL` for a disposable PostgreSQL instance before running the loop.

GitHub Actions runs the stress suites on pull requests and pushes to `main`. To compare build phases locally, run `cargo run --release --locked -- russet:check --timings` from an app directory. For an audit of indexable pages, use `russet:check --seo --json`.

From the repository root, with Python 3.10+, Node.js 22+ and Chromium:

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
