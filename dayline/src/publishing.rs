use russet::{BuildContext, BuildError, BuildStage, BuildTask};
use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;

#[derive(Serialize, Deserialize)]
pub struct Walk {
    station: u16,
    minutes: u16,
    area: String,
    cover: String,
    alt: String,
}

pub struct Audit(pub BuildStage);

impl BuildTask for Audit {
    fn name(&self) -> &str {
        match self.0 {
            BuildStage::BeforeRender => "check walk stations",
            BuildStage::AfterRender => "check timetable downloads",
            BuildStage::BeforePublish => "write publication totals",
        }
    }
    fn stage(&self) -> BuildStage {
        self.0
    }
    fn run(&self, ctx: &BuildContext<'_>) -> russet::Result<()> {
        let stations: BTreeSet<_> = ctx
            .plan
            .iter()
            .filter_map(|t| {
                t.canonical_path
                    .strip_prefix("/stations/")?
                    .trim_end_matches('/')
                    .parse::<u16>()
                    .ok()
            })
            .collect();
        match self.0 {
            BuildStage::BeforeRender => {
                for entry in ctx.content.entries("guides") {
                    let walk = entry
                        .data::<Walk>()
                        .ok_or_else(|| BuildError::other("missing walk metadata"))?;
                    if !stations.contains(&walk.station)
                        || walk.minutes == 0
                        || walk.alt.trim().is_empty()
                        || entry.date.is_none()
                    {
                        return Err(BuildError::other(format!(
                            "{}: expected a valid station, walking time, image description and date",
                            entry.slug
                        )));
                    }
                }
            }
            BuildStage::AfterRender => {
                for id in stations {
                    if !ctx.staging.join(format!("departures/{id}.csv")).is_file() {
                        return Err(BuildError::other(format!(
                            "missing departures for station {id}"
                        )));
                    }
                }
            }
            BuildStage::BeforePublish => {
                let info = serde_json::json!({"targets":ctx.plan.len(),"stations":stations.len(),
                    "articles":ctx.content.all().len(),"rides":ctx.plan.iter().filter(|t|t.canonical_path.starts_with("/ride/")).count()});
                std::fs::write(ctx.staging.join("publication.json"), info.to_string())?;
            }
        }
        Ok(())
    }
}
