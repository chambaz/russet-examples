use laravel::{Application, foundation::ApplicationBuilder, prelude::*};
use russet::{Feed, MarkdownCollection, RussetConfig, RussetServiceProvider, Search};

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
        .with_config(|c, _| {
            c.section_mut::<RussetConfig>()
                .inertia(true)
                .render_concurrency(8)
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
                        .index_inertia("/issue/", "Issue")
                        .inertia("Story")
                        .inertia_fields(["by", "kind", "plates", "captions"])
                        .feed(
                            Feed::atom("/issue.xml")
                                .title("Monochrome")
                                .author("Monochrome"),
                        ),
                )
                .collection(
                    MarkdownCollection::new("archive")
                        .index_inertia("/archive/", "Archive")
                        .inertia_template("Plate")
                        .template("record")
                        .inertia_fields([
                            "maker", "year", "place", "subject", "credit", "number", "plate",
                        ])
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

struct PublicPages;

impl laravel::inertia::Middleware for PublicPages {
    async fn share(&self, request: &Request) -> laravel::Result<laravel::inertia::Props> {
        if request.path().trim_end_matches('/') == "/archive"
            || request.path().starts_with("/archive/page/")
        {
            let mut plates = Vec::new();
            for file in std::fs::read_dir(laravel::config().app.public_path("plates"))? {
                if let Some(id) = file?.file_name().to_string_lossy().strip_suffix(".jpg") {
                    plates.push(id.to_owned());
                }
            }
            plates.sort();
            return Ok(laravel::inertia::props! { plates => plates });
        }
        if !request.path().starts_with("/issue/") {
            return Ok(laravel::inertia::Props::new());
        }
        let repo = laravel::resolve::<russet::ContentRepository>().await?;
        let mut credits = serde_json::Map::new();
        let permalink = format!("{}/", request.path().trim_end_matches('/'));
        if let Some(story) = repo.by_permalink(&permalink)
            && let Some(data) = story.data::<russet::Metadata>()
            && let Some(plates) = data.get("plates").and_then(|v| v.as_array())
        {
            for id in plates {
                let id = id.to_string();
                let work = repo
                    .find("archive", &id)
                    .and_then(|entry| entry.data::<russet::Metadata>())
                    .ok_or_else(|| laravel::Error::msg(format!("Unknown plate {id}")))?;
                let thumb = repo.jpeg_thumbnail(&format!("/plates/{id}.jpg"), 340)?;
                credits.insert(
                    id,
                    serde_json::json!({"maker":work["maker"], "thumb":thumb}),
                );
            }
        }
        let contents = repo.entries("issue").into_iter().take(12).map(|entry| {
            let data = entry.data::<russet::Metadata>().expect("untyped issue");
            serde_json::json!({"title":entry.title,"permalink":entry.permalink,"data":{"kind":data["kind"],"by":data["by"]}})
        }).collect::<Vec<_>>();
        Ok(laravel::inertia::props! { credits => credits, contents => contents })
    }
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
