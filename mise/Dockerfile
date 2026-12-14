FROM node:24-bookworm AS node
FROM rust:1-bookworm AS build
COPY --from=node /usr/local/ /usr/local/
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
RUN mkdir src && touch src/main.rs src/lib.rs && cargo fetch --locked
COPY . .
RUN npm ci && cargo build --release --locked
ARG APP_URL
RUN cp .env.example .env && APP_URL="${APP_URL:?Set APP_URL}" npm run export \
    && rm _site/.russet-manifest.json

FROM debian:bookworm-slim
WORKDIR /app
COPY --from=build /app/target/release/mise /usr/local/bin/
COPY --from=build /app/_site _site
COPY resources resources
COPY .env.example .env
USER 65534
CMD ["mise", "serve-kitchen"]
