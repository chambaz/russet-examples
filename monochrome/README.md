# Monochrome

[Live magazine](https://monochrome-production-3c3cda12.up.railway.app/) · Railway root `/monochrome` · health check `GET /` · verified on RC4 (`ed899eb`).

An issue of original photography criticism and a searchable archive of 10,000 records.

```sh
cp .env.example .env
python3 scripts/archive.py
cargo run --release --locked -- russet:build
cargo run --release --locked -- russet:serve --port 8080
npm ci
CHROMIUM_PATH=/usr/bin/chromium npm test -- --stress
```

Edit `content/issue` in Markdown. Dates control order, newest first. Use `--drafts` for a private preview. Rebuild after a scheduled date to publish. Do not edit `content/archive`: the generator owns it. It expands the checked-in extract without network access. The stress test adds 40,000 temporary entries.

## Source

[Met Open Access snapshot](https://github.com/metmuseum/openaccess/tree/183c7833db6b66300c20ea1c7768abe02540ec66) (CC0). Download the LFS object `MetObjects.csv` and run `python3 scripts/archive.py --import-csv MetObjects.csv` to refresh. The import selects public-domain records from Photographs, then photographic ephemera. The issue launch date is the archive publication date. The original dates and credits appear on each record.

JPEG filenames are The Met object IDs. Each file came from `primaryImageSmall` on the museum's public collection API with `isPublicDomain` true. Other records link to the original museum page. A record number disambiguates identical titles. The search index loads only when a reader starts searching.
