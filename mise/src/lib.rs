use laravel::{Application, foundation::ApplicationBuilder, prelude::*};
use russet::{Feed, MarkdownCollection, RussetConfig, RussetServiceProvider, Search};
mod kitchen;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_providers(|p| {
            p.add(RussetServiceProvider);
        })
        .with_config(|c, _| {
            c.section_mut::<RussetConfig>()
                .route("/")
                .route("/404.html")
                .ignore_link("/kitchen/")
                .collection(
                    MarkdownCollection::new("recipes")
                        .template("recipe")
                        .feed(Feed::rss("/recipes.xml").title("Mise recipes")),
                )
                .search(
                    Search::new("/search.json")
                        .collection("recipes")
                        .unique_urls(true),
                );
        })
        .with_routing(|r, _| {
            r.routes(|r| {
                r.get("/", || async { view("home", ()) });
                r.get("/404.html", || async {
                    view("missing", ()).with_status(404)
                });
                r.get("/kitchen", || async { view("kitchen", ()) });
                r.post("/kitchen/api", kitchen::api);
            });
        })
}
