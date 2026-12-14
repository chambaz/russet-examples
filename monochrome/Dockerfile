FROM python:3.13-slim AS archive
WORKDIR /app
COPY scripts/archive.py scripts/
COPY source source
COPY public/plates public/plates
RUN python3 scripts/archive.py

FROM node:24-bookworm AS node
FROM rust:1-bookworm AS build
COPY --from=node /usr/local/ /usr/local/
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && touch src/main.rs src/lib.rs && cargo fetch --locked
COPY . .
RUN npm ci && cargo build --release --locked
COPY --from=archive /app/content/archive content/archive
ARG APP_URL
RUN cp .env.example .env && APP_URL="${APP_URL:?Set APP_URL}" npm run export

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/_site /srv
