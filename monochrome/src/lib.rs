use laravel::{Application, foundation::ApplicationBuilder, prelude::*};
use russet::{Feed, MarkdownCollection, RussetConfig, RussetServiceProvider, Search};

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_providers(|p| {
            p.add(RussetServiceProvider);
        })
        .with_config(|c, _| {
            c.section_mut::<RussetConfig>()
                .export_routes(true)
                .route("/404.html")
                .search(
                    Search::new("/search.json")
                        .unique_urls(true)
                        .collection("issue")
                        .collection("archive"),
                )
                .collection(
                    MarkdownCollection::new("issue")
                        .index("/issue/", "issue")
                        .template("story")
                        .feed(
                            Feed::atom("/issue.xml")
                                .title("Monochrome")
                                .author("Monochrome"),
                        ),
                )
                .collection(
                    MarkdownCollection::new("archive")
                        .index("/archive/", "archive")
                        .template("record")
                        .paginate(48)
                        .feed(
                            Feed::rss("/archive.xml")
                                .title("Monochrome archive")
                                .limit(20),
                        ),
                );
        })
        .with_routing(|r, _| {
            r.routes(|r| {
                r.get("/", || async { view("home", ()) });
                r.get("/404.html", || async {
                    view("missing", ()).with_status(404)
                });
            });
        })
}
