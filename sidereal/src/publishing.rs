use russet::{BuildContext, BuildError, BuildStage, BuildTask};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
pub struct Note {
    author: String,
    cover: String,
    alt: String,
    level: String,
}

pub struct Publication(pub BuildStage);

#[async_trait::async_trait]
impl BuildTask for Publication {
    fn name(&self) -> &str {
        match self.0 {
            BuildStage::BeforeRender => "check bylines",
            BuildStage::AfterRender => "check chart coverage",
            BuildStage::BeforePublish => "write inventory",
        }
    }
    fn stage(&self) -> BuildStage {
        self.0
    }
    fn modifies_html(&self) -> bool {
        false
    }
    async fn run(&self, ctx: &BuildContext<'_>) -> russet::Result<()> {
        match self.0 {
            BuildStage::BeforeRender => {
                for page in ctx.content.entries("journal") {
                    let note = page
                        .data::<Note>()
                        .ok_or_else(|| BuildError::other("missing journal metadata"))?;
                    if page.date.is_none()
                        || ctx.content.data()["authors"][&note.author].is_null()
                        || note.alt.trim().is_empty()
                    {
                        return Err(BuildError::other(format!(
                            "{} needs a date, known author and image description",
                            page.slug
                        )));
                    }
                }
            }
            BuildStage::AfterRender => {
                for month in 1..=12 {
                    if !ctx
                        .staging
                        .join(format!("sky/{month}/south/index.html"))
                        .is_file()
                    {
                        return Err(BuildError::other(format!(
                            "missing southern chart for month {month}"
                        )));
                    }
                }
            }
            BuildStage::BeforePublish => {
                let inventory = serde_json::json!({
                    "targets":ctx.plan.len(),
                    "stars":ctx.plan.iter().filter(|t|t.canonical_path.starts_with("/stars/")).count(),
                    "articles":ctx.content.all().len(),
                    "redirects":ctx.plan.iter().filter(|t|t.redirect.is_some()).count(),
                });
                std::fs::write(ctx.staging.join("inventory.json"), inventory.to_string())?;
            }
        }
        Ok(())
    }
}
