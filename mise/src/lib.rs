use laravel::{Application, foundation::ApplicationBuilder, prelude::*};
use russet::{Feed, MarkdownCollection, RussetConfig, RussetServiceProvider, Search};
mod kitchen;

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
                .route("/")
                .route("/404.html")
                .ignore_link("/kitchen/")
                .collection(
                    MarkdownCollection::new("recipes")
                        .inertia("Recipe")
                        .inertia_fields(["photo", "style", "minutes", "ingredients"])
                        .feed(Feed::rss("/recipes.xml").title("Mise recipes")),
                )
                .search(
                    Search::new("/search.json")
                        .collection("recipes")
                        .unique_urls(true),
                );
        })
        .with_routing(|r, _| {
            r.web(|r| {
                r.get("/", recipes);
            });
            r.routes(|r| {
                r.get("/404.html", || async {
                    view("missing", ()).with_status(404)
                });
                r.get("/kitchen", || async { view("kitchen", ()) });
                r.post("/kitchen/api", kitchen::api);
            });
        })
}

async fn recipes(
    repo: laravel::container::Inject<russet::ContentRepository>,
) -> laravel::inertia::Page {
    let root = laravel::config().app.url.trim_end_matches('/').to_owned();
    laravel::head::merge(
        laravel::head::Head::new()
            .title("Mise — Weeknight cooking")
            .description("Find a quick dinner, adjust the servings and plan a week of meals.")
            .canonical_url(format!("{root}/")),
    );
    let cards = repo.entries("recipes").into_iter().take(100).map(|entry| {
        let data = entry.data::<russet::Metadata>().expect("untyped recipe");
        serde_json::json!({"title":entry.title,"description":entry.description,"href":entry.permalink,
            "photo":data["photo"],"style":data["style"],"minutes":data["minutes"],"ingredients":data["ingredients"]})
    }).collect::<Vec<_>>();
    laravel::inertia::render("Recipes", laravel::inertia::props! { cards => cards })
}

struct PublicPages;

impl laravel::inertia::Middleware for PublicPages {
    async fn share(&self, request: &Request) -> laravel::Result<laravel::inertia::Props> {
        let repo = laravel::resolve::<russet::ContentRepository>().await?;
        let other = repo
            .all()
            .iter()
            .find(|entry| {
                entry.collection == "recipes"
                    && entry.permalink.trim_end_matches('/') != request.path().trim_end_matches('/')
            })
            .map(|entry| serde_json::json!({"title":entry.title,"href":entry.permalink}));
        Ok(laravel::inertia::props! {other => other})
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
