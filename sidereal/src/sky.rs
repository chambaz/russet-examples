use crate::catalog::{Catalog, Star};
use laravel::{container::Inject, prelude::*, view::View};
use serde::Serialize;

#[derive(Serialize)]
struct Point<'a> {
    star: &'a Star,
    x: i32,
    y: i32,
    radius: f64,
    label: bool,
}

// Azimuthal equidistant projection, viewed from below: east is on the left.
fn position(ra: f64, dec: f64, latitude: f64, sidereal: f64) -> Option<(i32, i32)> {
    let (sh, ch) = ((sidereal - ra) * 15.).to_radians().sin_cos();
    let (sd, cd) = dec.to_radians().sin_cos();
    let (sl, cl) = latitude.to_radians().sin_cos();
    let up = sl * sd + cl * cd * ch;
    if up < 0. {
        return None;
    }
    let radius = 256. * up.min(1.).acos() / std::f64::consts::FRAC_PI_2;
    let angle = (cd * sh).atan2(cl * sd - sl * cd * ch);
    Some((
        (300. + radius * angle.sin()).round() as i32,
        (300. - radius * angle.cos()).round() as i32,
    ))
}

pub fn chart(sky: &Catalog, month: usize, south: bool, template: &str) -> View {
    // Mid-month, 21:00 local solar time. Approximate the Sun's RA from the equinox.
    let sidereal = (2 * month + 3) % 24;
    let latitude = if south { -35. } else { 40. };
    let mut labels = Vec::new();
    let mut points = Vec::new();
    for star in &sky.stars {
        if let Some((x, y)) = position(star.ra, star.dec, latitude, sidereal as f64) {
            let label = labels.len() < 7
                && star.mag < 2.
                && x < 470
                && (x - 300).pow(2) + (y - 300).pow(2) < 218 * 218
                && labels
                    .iter()
                    .all(|&(a, b): &(i32, i32)| (a - x).abs() > 105 || (b - y).abs() > 38);
            if label {
                labels.push((x, y));
            }
            points.push(Point {
                star,
                x,
                y,
                label,
                radius: ((5.8 - star.mag) * 0.53).max(0.6),
            });
        }
    }
    let picks: Vec<_> = points.iter().filter(|p| p.label).map(|p| p.star).collect();
    view(
        template,
        data! {points, picks, month, south, previous => (month+10)%12+1, next => month%12+1},
    )
}

pub async fn home(sky: Inject<Catalog>) -> View {
    chart(&sky, 1, false, "home")
}

pub async fn month(Params(number): Params<usize>, sky: Inject<Catalog>) -> laravel::Result<View> {
    if !(1..=12).contains(&number) {
        return Err(laravel::abort(404));
    }
    Ok(chart(&sky, number, false, "sky"))
}

pub async fn southern(
    Params(number): Params<usize>,
    sky: Inject<Catalog>,
) -> laravel::Result<View> {
    if !(1..=12).contains(&number) {
        return Err(laravel::abort(404));
    }
    Ok(chart(&sky, number, true, "sky"))
}

#[test]
fn horizon_and_orientation() {
    assert_eq!(position(5., 40., 40., 5.), Some((300, 300)));
    assert_eq!(position(5., -60., 40., 5.), None);
    assert!(position(8., 0., 40., 5.).unwrap().0 < 300);
}
