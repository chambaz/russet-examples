use laravel::{Application, container::Inject, prelude::*, view::View};
use laravel::{
    head::{Head, Robots},
    inertia::{self, Page, props},
};
use russet::{RouteProvider, SearchDocument, SearchProvider};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write;

type Id = u16;

#[derive(Deserialize, Serialize)]
struct Station {
    name: String,
    lat: f64,
    lon: f64,
    #[serde(skip_deserializing)]
    lines: BTreeSet<String>,
}

#[derive(Deserialize)]
struct Call(Id, u32, u32); // Station, arrival and departure in seconds from service midnight.

#[derive(Deserialize)]
struct Train {
    line: String,
    toward: String,
    calls: Vec<Call>,
}

#[derive(Serialize)]
struct Ride {
    train: usize,
    depart: u32,
    arrive: u32,
    stops: usize,
}

#[derive(Deserialize)]
pub struct Network {
    date: String,
    version: String,
    stations: BTreeMap<Id, Station>,
    trains: Vec<Train>,
    #[serde(skip)]
    rides: BTreeMap<(Id, Id), Vec<Ride>>,
    #[serde(skip)]
    boards: BTreeMap<Id, Vec<(u32, usize)>>,
}

impl Network {
    pub fn load() -> Self {
        let mut net: Self = serde_json::from_str(include_str!("../timetable.json"))
            .expect("invalid timetable; regenerate it with scripts/import_gtfs.py");
        assert_eq!(
            net.date, "20261216",
            "update the service date and calendar export together"
        );
        for (n, train) in net.trains.iter().enumerate() {
            let mut seen = BTreeSet::new();
            for (i, &Call(from, arrival, depart)) in train.calls.iter().enumerate() {
                assert!(
                    seen.insert(from) && arrival <= depart,
                    "invalid call in train {n}"
                );
                net.stations
                    .get_mut(&from)
                    .expect("unknown stop")
                    .lines
                    .insert(train.line.clone());
                if i + 1 < train.calls.len() {
                    net.boards.entry(from).or_default().push((depart, n));
                }
                for (j, &Call(to, arrive, _)) in train.calls[i + 1..].iter().enumerate() {
                    assert!(depart < arrive, "non-increasing timetable for train {n}");
                    net.rides.entry((from, to)).or_default().push(Ride {
                        train: n,
                        depart,
                        arrive,
                        stops: j + 1,
                    });
                }
            }
        }
        for rides in net.rides.values_mut() {
            rides.sort_unstable_by_key(|r| (r.depart, r.arrive, r.train));
        }
        for board in net.boards.values_mut() {
            board.sort_unstable();
        }
        net
    }

    pub(crate) fn station_ids(&self) -> impl ExactSizeIterator<Item = Id> + '_ {
        self.stations.keys().copied()
    }

    pub(crate) fn has_station(&self, id: Id) -> bool {
        self.stations.contains_key(&id)
    }

    pub(crate) fn pair_count(&self) -> usize {
        self.rides.len()
    }

    fn destinations(&self, from: Id) -> impl Iterator<Item = Id> + '_ {
        self.rides
            .range((from, 0)..=(from, Id::MAX))
            .map(|(&(.., to), _)| to)
    }

    fn directory(&self) -> Vec<(Id, &Station)> {
        let mut stops: Vec<_> = self.stations.iter().map(|(&id, s)| (id, s)).collect();
        stops.sort_by_key(|(_, s)| &s.name);
        stops
    }
}

pub struct Routes;

#[async_trait::async_trait]
impl RouteProvider for Routes {
    async fn paths(&self, _: &Application) -> russet::Result<Vec<String>> {
        let net = laravel::resolve::<Network>().await?;
        Ok(net
            .stations
            .keys()
            .map(|s| format!("/stations/{s}"))
            .chain(net.rides.keys().map(|(a, b)| format!("/ride/{a}/{b}")))
            .chain((1..=net.trains.len()).map(|n| format!("/trains/{n}")))
            .collect())
    }
}

#[async_trait::async_trait]
impl SearchProvider for Routes {
    async fn documents(&self) -> laravel::Result<Vec<SearchDocument>> {
        let net = laravel::resolve::<Network>().await?;
        Ok(net
            .directory()
            .into_iter()
            .map(|(id, s)| {
                let mut doc = SearchDocument::new("stations", format!("/stations/{id}"), &s.name);
                doc.tags = s.lines.iter().cloned().collect();
                doc.content = format!("Station {id}");
                doc
            })
            .collect())
    }
}

pub async fn home(net: Inject<Network>) -> View {
    let choices: Vec<_> = net
        .directory()
        .into_iter()
        .map(|(id, s)| {
            (
                id,
                s,
                net.destinations(id)
                    .map(|to| to.to_string())
                    .collect::<Vec<_>>()
                    .join(" "),
            )
        })
        .collect();
    view("home", data! {choices})
}

pub async fn directory(net: Inject<Network>) -> View {
    view("directory", data! {stations=>net.directory()})
}

fn label(station: &Station) -> String {
    format!(
        "{} ({})",
        station.name,
        station.lines.iter().cloned().collect::<Vec<_>>().join(", ")
    )
}

fn metadata(path: &str, title: String, description: String) {
    let root = laravel::config().app.url.trim_end_matches('/').to_owned();
    laravel::head::merge(
        Head::new()
            .title(format!("{title} / Dayline"))
            .description(description)
            .canonical_url(format!("{root}{path}")),
    );
}

pub async fn station(Params(id): Params<Id>, net: Inject<Network>) -> laravel::Result<Page> {
    let station = net.stations.get(&id).ok_or_else(|| laravel::abort(404))?;
    let mut destinations: Vec<_> = net
        .destinations(id)
        .map(|to| (to, &net.stations[&to]))
        .collect();
    destinations.sort_by_key(|(_, s)| &s.name);
    metadata(
        &format!("/stations/{id}/"),
        label(station),
        format!(
            "Explore {} direct destinations from {} and download the departure board.",
            destinations.len(),
            station.name
        ),
    );
    Ok(inertia::render(
        "Station",
        props! {station => serde_json::json!(station), id => id, destinations => serde_json::json!(destinations)},
    ))
}

// A service-day hour can exceed 23. Keep the date boundary visible in CSV and HTML.
fn clock(time: u32) -> String {
    format!("{:02}:{:02}:{:02}", time / 3600, time / 60 % 60, time % 60)
}

pub async fn departures(
    Params(filename): Params<String>,
    net: Inject<Network>,
) -> laravel::Result<Response> {
    let board = filename
        .strip_suffix(".csv")
        .and_then(|s| s.parse::<Id>().ok())
        .and_then(|id| net.boards.get(&id))
        .ok_or_else(|| laravel::abort(404))?;
    let mut csv = String::from("service_date,departure,line,destination,train\r\n");
    for &(time, n) in board {
        let t = &net.trains[n];
        writeln!(
            csv,
            "{},{},{},\"{}\",{}\r",
            net.date,
            clock(time),
            t.line,
            t.toward.replace('"', "\"\""),
            n + 1
        )
        .expect("write to String");
    }
    Ok(([("content-type", "text/csv; charset=utf-8")], csv).into_response())
}

pub async fn ride(Params((a, b)): Params<(Id, Id)>, net: Inject<Network>) -> laravel::Result<Page> {
    let rides = net.rides.get(&(a, b)).ok_or_else(|| laravel::abort(404))?;
    let rows: Vec<_> = rides
        .iter()
        .map(|r| {
            let train = &net.trains[r.train];
            (
                r.train + 1,
                &train.line,
                &train.toward,
                clock(r.depart),
                clock(r.arrive),
                r.stops,
                (r.arrive - r.depart).div_ceil(60),
            )
        })
        .collect();
    let from = &net.stations[&a];
    let to = &net.stations[&b];
    metadata(
        &format!("/ride/{a}/{b}/"),
        format!("{} to {}", label(from), label(to)),
        format!(
            "{} departures from {} to {} without a transfer on December 16, 2026.",
            rows.len(),
            from.name,
            to.name
        ),
    );
    Ok(inertia::render(
        "Ride",
        props! {a => a, b => b, from => serde_json::json!(from),
        to => serde_json::json!(to), rows => serde_json::json!(rows), reverse => net.rides.contains_key(&(b,a))},
    ))
}

pub async fn train(Params(n): Params<usize>, net: Inject<Network>) -> laravel::Result<Page> {
    let train = n
        .checked_sub(1)
        .and_then(|i| net.trains.get(i))
        .ok_or_else(|| laravel::abort(404))?;
    let calls: Vec<_> = train
        .calls
        .iter()
        .map(|&Call(id, arr, dep)| {
            let s = &net.stations[&id];
            (id, &s.name, clock(arr), clock(dep), s.lat, s.lon)
        })
        .collect();
    laravel::head::merge(
        Head::new()
            .title(format!("Train {n} to {} / Dayline", train.toward))
            .robots(Robots::NoIndex),
    );
    Ok(inertia::render(
        "Train",
        props! {n => n, calls => serde_json::json!(calls), line => train.line.clone(), toward => train.toward.clone()},
    ))
}

pub async fn line(Params(code): Params<String>, net: Inject<Network>) -> laravel::Result<View> {
    let runs: Vec<_> = net
        .trains
        .iter()
        .enumerate()
        .filter(|(_, t)| t.line == code)
        .collect();
    if runs.is_empty() {
        return Err(laravel::abort(404));
    }
    let stops: Vec<_> = net
        .directory()
        .into_iter()
        .filter(|(_, s)| s.lines.contains(&code))
        .collect();
    let mut departures: Vec<_> = runs
        .iter()
        .map(|(n, t)| {
            let Call(id, _, dep) = t.calls[0];
            (clock(dep), n + 1, &net.stations[&id].name, &t.toward)
        })
        .collect();
    departures.sort_unstable();
    Ok(view("line", data! {code,departures,stops}))
}

pub async fn summary(net: Inject<Network>) -> Json<serde_json::Value> {
    Json(
        serde_json::json!({"date":net.date,"source":net.version,"stations":net.stations.len(),
        "trains":net.trains.len(),"pairs":net.rides.len(),"options":net.rides.values().map(Vec::len).sum::<usize>()}),
    )
}

#[test]
fn direct_rides_follow_real_stopping_patterns() {
    let net = Network::load();
    assert_eq!(net.rides[&(127, 142)].len(), 231);
    assert!(!net.rides.contains_key(&(127, 701))); // Different platforms at Times Square.
    assert!(
        net.rides[&(723, 701)]
            .iter()
            .any(|r| net.trains[r.train].line == "7X")
    );
    assert!(net.rides[&(723, 701)].iter().any(|r| r.arrive > 86400));
    assert_eq!(clock(88200), "24:30:00");
}
