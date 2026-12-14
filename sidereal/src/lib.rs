mod catalog;
mod publishing;
mod sky;

use laravel::{Application, foundation::ApplicationBuilder, prelude::*};
use publishing::{Note, Publication};
use russet::{
    BuildStage, Feed, Highlighting, MarkdownCollection, RussetConfig, RussetServiceProvider,
    Search, Seo, Taxonomy,
};

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_providers(|p| {
            p.add(RussetServiceProvider);
        })
        .with_services(|s| {
            s.instance(catalog::Catalog::load());
        })
        .with_config(|c, env| {
            c.section_mut::<RussetConfig>()
                .export_routes(true)
                .route("/404.html")
                .routes_from("/sky/{slug}", (1..=12).map(|m| m.to_string()))
                .route_provider(catalog::AtlasRoutes)
                .crawl(true)
                .max_crawl_depth(2)
                .max_crawl_pages(128)
                .render_concurrency(env.get("RENDER_CONCURRENCY").unwrap_or(8))
                .smart_punctuation(true)
                .syntax_highlighting(Highlighting::classes("github-light", "github-dark"))
                .seo(
                    Seo::new()
                        .title_separator(" · ")
                        .image_alt("The Milky Way above a snowy ridge"),
                )
                .search(
                    Search::new("/search.json")
                        .unique_urls(true)
                        .provider(catalog::AtlasRoutes)
                        .collection("journal")
                        .collection("guides"),
                )
                .collection(
                    MarkdownCollection::new("journal")
                        .index("/journal/", "listing")
                        .template("article")
                        .paginate(4)
                        .front_matter::<Note>()
                        .taxonomy(Taxonomy::new("tags").views("terms", "listing"))
                        .taxonomy(
                            Taxonomy::new("level")
                                .path("/levels/")
                                .views("terms", "listing"),
                        )
                        .feed(
                            Feed::atom("/atom.xml")
                                .title("Sidereal Journal")
                                .author("Sidereal")
                                .limit(6)
                                .home("/journal/"),
                        )
                        .feed(Feed::rss("/rss.xml").title("Sidereal Journal").limit(10)),
                )
                .collection(
                    MarkdownCollection::new("guides")
                        .permalink("/guides/{path}/")
                        .index("/guides/", "listing")
                        .template("article"),
                )
                .build_task(Publication(BuildStage::BeforeRender))
                .build_task(Publication(BuildStage::AfterRender))
                .build_task(Publication(BuildStage::BeforePublish));
        })
        .with_routing(|r, _| {
            r.routes(|r| {
                r.get("/", sky::home);
                r.get("/atlas", catalog::atlas);
                r.get("/atlas/{code}", catalog::group);
                r.get("/stars/{id}", catalog::star);
                r.get("/download/{file}", catalog::download);
                r.get("/catalog.json", catalog::catalog);
                r.get("/sky/{month}", sky::month);
                r.get("/sky/{month}/south", sky::southern);
                r.permanent_redirect("/sky", "/sky/1");
                r.permanent_redirect("/blog", "/journal");
                r.permanent_redirect("/start", "/guides/basics/first-night");
                r.get("/about", || async { view("about", ()) });
                r.get("/search", || async { view("search", ()) });
                r.get("/resources", || async { view("resources", ()) });
                r.get("/404.html", missing);
                r.fallback(missing);
                r.get("/robots.txt", || async {
                    format!(
                        "User-agent: *\nAllow: /\nSitemap: {}/sitemap.xml\n",
                        laravel::config().app.url.trim_end_matches('/')
                    )
                });
            });
        })
}

async fn missing() -> laravel::view::View {
    view("missing", ()).with_status(404)
}
