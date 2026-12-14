use laravel::{Application, container::Inject, prelude::*, view::View};
use laravel::{
    head::Head,
    inertia::{self, Page, props},
};
use russet::RouteProvider;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Deserialize, Serialize)]
pub struct Star {
    pub hip: u32,
    pub name: String,
    pub con: String,
    pub ra: f64,
    pub dec: f64,
    pub mag: f64,
    pub ly: Option<f64>,
    pub spectrum: String,
}

#[derive(Deserialize, Serialize)]
pub struct Catalog {
    pub groups: BTreeMap<String, String>,
    pub stars: Vec<Star>,
    #[serde(skip)]
    by_id: BTreeMap<u32, usize>,
}

impl Catalog {
    pub fn load() -> Self {
        let mut catalog: Self = serde_json::from_str(include_str!("../catalog.json"))
            .expect("catalog.json must be a HYG subset");
        for (index, star) in catalog.stars.iter().enumerate() {
            assert!(catalog.groups.contains_key(&star.con));
            assert!(catalog.by_id.insert(star.hip, index).is_none());
        }
        catalog
    }

    fn members(&self, code: &str) -> impl Iterator<Item = &Star> {
        self.stars.iter().filter(move |s| s.con == code)
    }
}

pub struct AtlasRoutes;

#[async_trait::async_trait]
impl russet::SearchProvider for AtlasRoutes {
    async fn documents(&self) -> laravel::Result<Vec<russet::SearchDocument>> {
        use russet::SearchDocument;
        let sky = laravel::resolve::<Catalog>().await?;
        let groups = sky.groups.iter().map(|(code, name)| {
            let mut doc = SearchDocument::new("constellations", format!("/atlas/{code}"), name);
            doc.tags.push(code.clone());
            doc
        });
        let stars = sky.stars.iter().map(|star| {
            let mut doc = SearchDocument::new(
                "stars",
                format!("/stars/{}", star.hip),
                format!("{} · {}", star.name, sky.groups[&star.con]),
            );
            doc.content = format!("HIP {}", star.hip);
            doc
        });
        Ok(groups.chain(stars).collect())
    }
}

#[async_trait::async_trait]
impl RouteProvider for AtlasRoutes {
    async fn paths(&self, _: &Application) -> russet::Result<Vec<String>> {
        let sky = laravel::resolve::<Catalog>().await?;
        Ok(sky
            .stars
            .iter()
            .map(|s| format!("/stars/{}", s.hip))
            .chain(sky.groups.keys().map(|key| format!("/atlas/{key}")))
            .collect())
    }
}

pub async fn atlas(sky: Inject<Catalog>) -> View {
    let mut groups: Vec<_> = sky
        .groups
        .iter()
        .map(|(code, name)| (code, name, sky.members(code).count()))
        .collect();
    groups.sort_by_key(|(_, name, _)| *name);
    view("atlas", data! { groups, stars => &sky.stars[..12] })
}

fn metadata(path: &str, title: String, description: String) {
    let root = laravel::config().app.url.trim_end_matches('/').to_owned();
    laravel::head::merge(
        Head::new()
            .title(format!("{title} · Sidereal"))
            .description(description)
            .canonical_url(format!("{root}{path}")),
    );
}

pub async fn group(Params(code): Params<String>, sky: Inject<Catalog>) -> laravel::Result<Page> {
    let name = sky.groups.get(&code).ok_or_else(|| laravel::abort(404))?;
    let stars: Vec<_> = sky.members(&code).collect();
    metadata(
        &format!("/atlas/{code}/"),
        format!("{name} star atlas"),
        format!(
            "{} bright stars in {name}, ordered by visual magnitude.",
            stars.len()
        ),
    );
    Ok(inertia::render(
        "Group",
        props! {name => name.clone(), code => code, stars => serde_json::json!(stars)},
    ))
}

pub async fn star(Params(id): Params<u32>, sky: Inject<Catalog>) -> laravel::Result<Page> {
    let &index = sky.by_id.get(&id).ok_or_else(|| laravel::abort(404))?;
    let star = &sky.stars[index];
    let neighbors: Vec<_> = sky
        .members(&star.con)
        .filter(|s| s.hip != id)
        .take(4)
        .collect();
    let name = &sky.groups[&star.con];
    metadata(
        &format!("/stars/{id}/"),
        format!("{} · {name}", star.name),
        format!(
            "Find {} in {name}. Visual magnitude {}, declination {}°.",
            star.name, star.mag, star.dec
        ),
    );
    Ok(inertia::render(
        "Star",
        props! {star => serde_json::json!(star), neighbors => serde_json::json!(neighbors), name => name.clone()},
    ))
}

pub async fn catalog(sky: Inject<Catalog>) -> Json<serde_json::Value> {
    Json(serde_json::to_value(&*sky).expect("catalog contains only JSON fields"))
}

// These paths are discovered by crawling links from the constellation pages.
pub async fn download(
    Params(file): Params<String>,
    sky: Inject<Catalog>,
) -> laravel::Result<Response> {
    use std::fmt::Write;
    let code = file
        .strip_suffix(".csv")
        .filter(|s| sky.groups.contains_key(*s))
        .ok_or_else(|| laravel::abort(404))?;
    let mut csv = String::from("hip,ra_hours,dec_degrees,magnitude\n");
    for s in sky.members(code) {
        writeln!(csv, "{},{},{},{}", s.hip, s.ra, s.dec, s.mag).expect("writing to String");
    }
    Ok(([("content-type", "text/csv; charset=utf-8")], csv).into_response())
}
