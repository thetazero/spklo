//! What the server counts of itself, told at /metrics as Prometheus reads it. Anyone can read it, so it's only totals. And
//! only the types below, so it stays short.
use std::collections::BTreeMap;
use std::fmt::Write;
use std::sync::Mutex;
use std::time::Duration;

/// The first bucket is for up to 10 microseconds, each is for a quarter longer than the one before it, and the last for up to 11 seconds.
const BUCKETS: i32 = 63;
fn bound(bucket: i32) -> f64 {
    1e-5 * 1.25f64.powi(bucket)
}

#[derive(Default)]
struct Times {
    /// By bucket. What took longer than any is only in `count`.
    buckets: BTreeMap<i32, u64>,
    count: u64,
    sum: f64,
}

/// How long requests took, by their type and the first digit of their status.
#[derive(Default)]
pub struct Requests(Mutex<BTreeMap<(&'static str, u16), Times>>);

impl Requests {
    pub fn add(&self, kind: &'static str, status: u16, took: Duration) {
        let took = took.as_secs_f64();
        let mut all = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let times = all.entry((kind, status / 100)).or_default();
        if let Some(bucket) = (0..BUCKETS).find(|b| took <= bound(*b)) {
            *times.buckets.entry(bucket).or_default() += 1;
        }
        times.count += 1;
        times.sum += took;
    }

    /// As a histogram of Prometheus.
    pub fn write(&self, page: &mut String, name: &str) {
        let all = self.0.lock().unwrap_or_else(|e| e.into_inner());
        let mut line = |text: String| writeln!(page, "{text}").expect("it's in memory");
        line(format!("# HELP {name} How long requests took to answer, by type and status."));
        line(format!("# TYPE {name} histogram"));
        for ((kind, status), times) in &*all {
            let labels = format!("type=\"{kind}\",status=\"{status}xx\"");
            let mut count = 0;
            for bucket in 0..BUCKETS {
                count += times.buckets.get(&bucket).unwrap_or(&0);
                line(format!("{name}_bucket{{{labels},le=\"{:.3e}\"}} {count}", bound(bucket)));
            }
            line(format!("{name}_bucket{{{labels},le=\"+Inf\"}} {}", times.count));
            line(format!("{name}_sum{{{labels}}} {}", times.sum));
            line(format!("{name}_count{{{labels}}} {}", times.count));
        }
    }
}

pub fn gauge(page: &mut String, name: &str, about: &str, value: impl std::fmt::Display) {
    writeln!(page, "# HELP {name} {about}\n# TYPE {name} gauge\n{name} {value}").expect("it's in memory");
}

/// What a request is for, or None if it isn't timed, as whoever watches the server asks all the time.
pub fn kind(path: &str) -> Option<&'static str> {
    Some(match path {
        "/healthz" | "/metrics" => return None,
        "/" | "/index.html" => "page",
        "/api/games" | "/api/log" => "games",
        "/api/history" => "history",
        "/api/balanced" => "balanced",
        "/api/events" => "record",
        _ => "file",
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requests_are_a_histogram_for_each_type_and_status() {
        let requests = Requests::default();
        for (status, ms) in [(200, 1), (204, 30), (200, 60_000), (404, 1)] {
            requests.add("page", status, Duration::from_millis(ms));
        }
        let mut page = String::new();
        requests.write(&mut page, "took");
        let counts = |labels: &str| -> Vec<u64> { page.lines().filter(|l| l.starts_with(&format!("took_bucket{{type=\"page\",{labels}"))).map(|l| l.rsplit(' ').next().unwrap().parse().unwrap()).collect() };
        let ok = counts("status=\"2xx\"");
        assert!(ok.is_sorted() && ok.len() == BUCKETS as usize + 1, "{page}");
        assert_eq!((ok[0], ok[BUCKETS as usize - 1], ok[BUCKETS as usize]), (0, 2, 3)); // a minute is longer than any bucket
        assert_eq!(counts("status=\"4xx\"").last(), Some(&1));
        assert!(page.contains("took_count{type=\"page\",status=\"2xx\"} 3\n"), "{page}");
        // Every bound is a number of its own, and the last is long enough.
        let bounds: std::collections::BTreeSet<_> = (0..BUCKETS).map(|b| format!("{:.3e}", bound(b))).collect();
        assert!(bounds.len() == BUCKETS as usize && bound(BUCKETS - 1) > 10.0);
    }
}
