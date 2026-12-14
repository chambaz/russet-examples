use crate::network::Network;
use russet::{BuildContext, BuildError, BuildStage, BuildTask};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
pub struct Walk {
    station: u16,
    minutes: u16,
    area: String,
    cover: String,
    alt: String,
}

pub struct Audit(pub BuildStage);

#[async_trait::async_trait]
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
    fn modifies_html(&self) -> bool {
        false
    }

    async fn run(&self, ctx: &BuildContext<'_>) -> russet::Result<()> {
        let network = laravel::resolve::<Network>().await?;
        match self.0 {
            BuildStage::BeforeRender => {
                for entry in ctx.content.entries("guides") {
                    let walk = entry
                        .data::<Walk>()
                        .ok_or_else(|| BuildError::other("missing walk metadata"))?;
                    if !network.has_station(walk.station)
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
                for id in network.station_ids() {
                    if !ctx.staging.join(format!("departures/{id}.csv")).is_file() {
                        return Err(BuildError::other(format!(
                            "missing departures for station {id}"
                        )));
                    }
                }
            }
            BuildStage::BeforePublish => {
                let info = serde_json::json!({
                    "targets": ctx.plan.len(),
                    "stations": network.station_ids().len(),
                    "articles": ctx.content.all().len(),
                    "rides": network.pair_count(),
                });
                std::fs::write(ctx.staging.join("publication.json"), info.to_string())?;
            }
        }
        Ok(())
    }
}
