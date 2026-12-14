mod network;
mod publishing;

use laravel::{Application, foundation::ApplicationBuilder, prelude::*};
use russet::{
    BuildStage, Feed, Highlighting, MarkdownCollection, RussetConfig, RussetServiceProvider,
    Search, Seo, Taxonomy,
};

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_middleware(|middleware, _| {
            middleware.web(|web| {
                web.append(laravel::inertia::middleware(PublicPages));
            });
        })
        .with_head(|head, _| {
            head.defaults(laravel::head::Head::new().title_template("%s"));
        })
        .with_providers(|p| {
            p.add(RussetServiceProvider);
        })
        .with_services(|s| {
            s.instance(network::Network::load());
        })
        .with_config(|c, env| {
            c.section_mut::<RussetConfig>()
                .inertia(true)
                .export_routes(true)
                .route("/404.html")
                .routes_from("/lines/{slug}", ["1", "2", "3", "7", "7X"])
                .route_provider(network::Routes)
                .crawl(true)
                .max_crawl_depth(2)
                .max_crawl_pages(150)
                .render_concurrency(env.get("RENDER_CONCURRENCY").unwrap_or(8))
                .smart_punctuation(true)
                .syntax_highlighting(Highlighting::classes("github-light", "github-dark"))
                .seo(
                    Seo::new()
                        .title_separator(" / ")
                        .image_alt("A Manhattan street at dusk"),
                )
                .search(
                    Search::new("/search.json")
                        .unique_urls(true)
                        .provider(network::Routes),
                )
                .collection(
                    MarkdownCollection::new("guides")
                        .index("/guides/", "guides")
                        .template("guide")
                        .paginate(3)
                        .front_matter::<publishing::Walk>()
                        .taxonomy(Taxonomy::new("tags").views("topics", "guides"))
                        .taxonomy(
                            Taxonomy::new("area")
                                .path("/areas/")
                                .views("topics", "guides"),
                        )
                        .feed(
                            Feed::atom("/walks.xml")
                                .title("Dayline walks")
                                .home("/guides/")
                                .author("Dayline"),
                        )
                        .feed(Feed::rss("/rss.xml").title("Dayline walks").limit(4)),
                )
                .collection(
                    MarkdownCollection::new("handbook")
                        .permalink("/handbook/{path}/")
                        .index("/handbook/", "handbook")
                        .template("help"),
                )
                .build_task(publishing::Audit(BuildStage::BeforeRender))
                .build_task(publishing::Audit(BuildStage::AfterRender))
                .build_task(publishing::Audit(BuildStage::BeforePublish));
        })
        .with_routing(|r, _| {
            r.web(|r| {
                r.get("/stations/{id}", network::station);
                r.get("/ride/{from}/{to}", network::ride);
                r.get("/trains/{id}", network::train);
            });
            r.routes(|r| {
                r.get("/", network::home);
                r.get("/stations", network::directory);
                r.get("/lines/{code}", network::line);
                r.get("/departures/{file}", network::departures);
                r.get("/network.json", network::summary);
                r.get("/saved", || async { view("saved", ()) });
                r.get("/about", || async { view("about", ()) });
                r.get("/search", || async { view("search", ()) });
                r.get("/robots.txt", || async {
                    format!(
                        "User-agent: *\nAllow: /\nSitemap: {}/sitemap.xml\n",
                        laravel::config().app.url.trim_end_matches('/')
                    )
                });
                r.permanent_redirect("/walks", "/guides");
                r.permanent_redirect("/timetable", "/stations");
                r.get("/404.html", missing);
                r.fallback(missing);
            });
        })
}

async fn missing() -> laravel::view::View {
    view("missing", ()).with_status(404)
}

struct PublicPages;

impl laravel::inertia::Middleware for PublicPages {
    fn configure(&self, config: laravel::inertia::Config) -> laravel::inertia::Config {
        russet::inertia::configure(config)
    }

    fn root_view(
        &self,
        page: &laravel::inertia::RootPage<'_>,
    ) -> laravel::Result<laravel::view::Html> {
        russet::inertia::capture(page)?;
        let assets = russet::inertia::vite(["resources/js/app.tsx"])?;
        page.view("app").with_html("assets", assets).render()
    }
}
