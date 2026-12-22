# Mise

Build the public pages with Node 24 (npm 11.10 or newer) and Rust 1.99.
Set `APP_URL` before the export.
The build starts one local Inertia renderer on port 13714 and stops it before
deployment. Use `npm test -- --stress` for the full publishing checks.

[Live cookbook](https://mise.russet.site/) · Railway root `/mise` · health check `GET /`.

The public list and recipes use Inertia. Change the serving count and follow another recipe. Save a copy opens the separate Laravel kitchen. The public build needs no database.

Four original recipes, a private cookbook and a weekly dinner planner. Search the public recipes by ingredient, cuisine or diet. Adjust servings, save a copy and choose dinner days. Save the access key shown on creation. Anyone with the key can open or delete the cookbook. There is no email recovery.

## Run locally

```sh
cp .env.example .env
export APP_URL=http://127.0.0.1:8080
npm ci
npm run export
docker run --rm -d --name kitchen -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=test postgres:17
export DATABASE_URL=postgres://postgres:test@127.0.0.1:5432/postgres
cargo run --locked --release -- serve-kitchen
```

Use the exact `APP_URL` in the browser. The full application runs at the origin root. The static export also supports a path prefix. The Docker command creates a disposable development database. Use persistent PostgreSQL for a deployment. The server applies `src/schema.sql` before it starts listening. Back up the database with `pg_dump -Fc` before upgrades and test `pg_restore` in an empty database.

## Write a recipe

Run `cargo run --release --locked -- russet:make recipes "Lemon pasta"`.
Replace the sample ingredients, photo and steps from the [recipe stub](resources/stubs/russet/recipes.md). The [recipe view](resources/js/app.tsx) uses `page.next` to keep the serving count as you browse. The last recipe has no next link. The [route configuration](src/lib.rs) keeps the kitchen private.

## Publication boundary

Only `/`, `/404.html` and the recipe collection are selected for export. Russet validates links except the explicit `/kitchen/` destination. Laravel Rust serves the kitchen and its same-origin JSON endpoint. The private pages reuse the public layout. The server resolves PostgreSQL at runtime. A public build needs no database or access keys.

Each kitchen holds one versioned document up to 256 KB. A stale update returns 409. Session cookies expire after seven days. Keys and session tokens are stored as digests. The checklist groups quantities by ingredient and unit, converting kilograms to grams, litres to millilitres and tablespoons to teaspoons. Use one line per ingredient, such as `120 g rice`. Editing the meal plan resets purchase checks.

## Verify

```sh
npm ci
TEST_DATABASE_URL="$DATABASE_URL" CHROMIUM_PATH=/usr/bin/chromium npm test -- --stress
```

Use a test database. The suite creates two kitchens, signs in on another device, checks ownership and stale writes, restarts the service, scans public files, checks rollback and publishes 2,000 temporary recipes.

Illustrative photography from [Unsplash](https://unsplash.com/license): [pasta](https://images.unsplash.com/photo-1473093295043-cdd812d0e601), [salad](https://images.unsplash.com/photo-1512621776951-a57141f2eefd), [toast](https://images.unsplash.com/photo-1541519227354-08fa5d50c44d) and [grains](https://images.unsplash.com/photo-1547592180-85f173990554).
