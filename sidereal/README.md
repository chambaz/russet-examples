# Sidereal

Build the public pages with Node 24 (npm 11.10 or newer) and Rust 1.99.
Set `APP_URL` before the export.
The build starts one local Inertia renderer on port 13714 and stops it before
deployment. Use `npm test -- --stress` for the full publishing checks.

[Live atlas](https://sidereal.russet.site/) · Railway root `/sidereal` · health check `GET /`.

The constellation and star pages use Inertia. Add a star to the comparison list, open a related star and compare magnitudes. Search still loads its own index.

Sidereal is a static field guide to 2,848 bright stars across 88 constellations. It
uses Laravel Rust 0.3.0 with the Russet Inertia feature. The catalog,
photos and articles are local. The site needs no database or runtime server.

## Preview

Use Rust 1.99 or later. Run these commands from the project root:

```sh
cp .env.example .env
npm ci
npm run export
cargo run --release --locked -- russet:serve --port 8080
```

Open <http://127.0.0.1:8080/>. Set `APP_URL` to the final public URL before
publishing `_site/`. For example, `https://example.org/field` builds links
for a server that mounts the contents of `_site/` at `/field/`.

Use `npm run render -- cargo run --release --locked -- russet:build --drafts` and `russet:serve --drafts` for a separate
`_site-drafts/` preview. Run `russet:list` to see where each target came from.

## Write a journal entry

Run `cargo run --release --locked -- russet:make journal "Morning sky"`.
The [stub](resources/stubs/russet/journal.md) supplies a known author and a cover for the [typed journal entry](src/publishing.rs). Replace the sample values before publishing. The [article template](resources/views/article.html) links to adjacent entries. To preserve an old URL, add `aliases` as in [Your first night outside](content/guides/basics/first-night.md).

## What the build exercises

- `src/lib.rs` registers static pages, redirects, a custom 404, JSON, robots.txt
  and 12 northern charts. `src/catalog.rs` supplies star and constellation URLs
  from the application container. Only crawling finds the 12 southern charts
  and 88 CSV downloads.
- `src/sky.rs` projects J2000 positions onto the sky at 40° N or 35° S.
  The charts approximate mid-month at 21:00 local solar time. They do not
  account for terrain, refraction or the movement of stars since J2000.
- The journal uses typed YAML metadata, image variants, a nested bundle,
  two paginated taxonomies, Atom and RSS. Guides use nested paths, TOML and
  YAML, tables, heading links and fenced code blocks.
- Templates use JSON, TOML and YAML site data, SEO tags and fingerprinted
  assets. A search provider adds stars and constellations to Russet’s Markdown
  index. Russet checks destinations and rejects duplicate URLs. The browser
  uses `site.base_path` to load one JSON file with 2,949 documents.
- `src/publishing.rs` checks bylines before rendering, checks chart coverage
  after rendering and writes `inventory.json` before publication. The tasks
  declare that they never modify HTML so Russet can reuse rendered links.

## Reproduce the checks

The integration suite needs Python 3.10+, Node.js 24 and Chromium. Install
Playwright’s browser with `npx playwright install chromium` or set
`CHROMIUM_PATH` to your local Chromium executable.

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo test --locked
npm ci
CHROMIUM_PATH=/usr/bin/chromium npm test -- --stress
```

The suite builds a release binary and runs it in a temporary copy of the site.
It compares every file at render concurrency 1 and 8, checks the manifest,
catalog, feeds, sitemap, SEO report and search, and drives Chromium at two viewport sizes
on both `/` and `/field/`. It also checks that draft previews, invalid metadata,
an unknown author and a broken fragment leave the production build intact.

`--stress` adds 10,000 temporary Markdown records, verifies their pages and
search entries, removes them and compares the entire output to the baseline.
Omit the flag for the standard suite. Build timings exclude compilation.

## Sources

`catalog.json`, the charts and CSV files adapt David Nash’s
[HYG v4.1](https://github.com/astronexus/HYG-Database/tree/main/hyg/CURRENT)
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
These adaptations use the same license. To reproduce the subset, run
`python3 scripts/catalog.py /path/to/hygdata_v41.csv` and rebuild the binary.
The script filters to records with HIP numbers, constellations and visual
magnitude ≤ 5.5. It rounds coordinates, converts parsecs to light-years and
maps missing distances to null.

Photographs are resized copies from [Unsplash](https://unsplash.com/license):
[ridge](https://images.unsplash.com/photo-1519681393784-d120267933ba),
[field](https://images.unsplash.com/photo-1475274047050-1d0c0975c63e),
[Orion](https://images.unsplash.com/photo-1516339901601-2e1b62dc0c45),
[Moon](https://images.unsplash.com/photo-1446941611757-91d2c3bd3d45),
[craters](https://images.unsplash.com/photo-1447433589675-4aaa569f3e05),
[Earth](https://images.unsplash.com/photo-1451187580459-43490279c0fa),
[nebula](https://images.unsplash.com/photo-1462331940025-496dfbfc7564),
[observer](https://images.unsplash.com/photo-1444703686981-a3abbc4d4fe3)
and [horizon](https://images.unsplash.com/photo-1419242902214-272b3f66ee7a).
