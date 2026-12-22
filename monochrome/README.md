# Monochrome

Build the public pages with Node 24 (npm 11.10 or newer) and Rust 1.99.
Set `APP_URL` before the export.
The build starts one local Inertia renderer on port 13714 and stops it before
deployment. Use `npm test -- --stress` for the full publishing checks.

[Live magazine](https://monochrome.russet.site/) · Railway root `/monochrome` · health check `GET /`.

Inertia connects the issue, essays, archive listings and illustrated records. Turn on Large type and follow a photographer into the archive. Records without a plate use MiniJinja. Search loads its index on demand.

An issue of original photography criticism and a searchable archive of 10,000 records.

```sh
cp .env.example .env
python3 scripts/archive.py
npm ci
npm run export
cargo run --release --locked -- russet:serve --port 8080
CHROMIUM_PATH=/usr/bin/chromium npm test -- --stress
```

Edit `content/issue` in Markdown. Dates control order, newest first. Use `--drafts` for a private preview. Rebuild after a scheduled date to publish. Do not edit `content/archive`: the generator owns it. It expands the checked-in extract without network access. The stress test adds 40,000 temporary entries.

## Write a photo essay

Run `cargo run --release --locked -- russet:make issue "First study"`.
In the [stub](resources/stubs/russet/issue.md), each plate ID has a matching caption. Choose plates from `public/plates/`. The [middleware](src/lib.rs) finds the essay by permalink and loads the credits. The [reader](resources/js/app.tsx) uses `page.previous` and `page.next` to change stories without losing the type size.

## Source

[Met Open Access snapshot](https://github.com/metmuseum/openaccess/tree/183c7833db6b66300c20ea1c7768abe02540ec66) (CC0). Download the LFS object `MetObjects.csv` and run `python3 scripts/archive.py --import-csv MetObjects.csv` to refresh. The import selects public-domain records from Photographs, then photographic ephemera. The issue launch date is the archive publication date. The original dates and credits appear on each record.

JPEG filenames are The Met object IDs. Each file came from `primaryImageSmall` on the museum's public collection API with `isPublicDomain` true. Other records link to the original museum page. A record number disambiguates identical titles. The search index loads only when a reader starts searching.
