//! Single-binary mode: release builds carry `public/` and `resources/views/` inside the executable.
//!
//! Laravel reads those directories from disk, so a binary started outside the project unpacks them
//! next to itself, writes a first-run `.env`, and migrates the SQLite database before serving.

use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};
use std::path::Path;
use std::process::{Child, Command};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use std::{env, fs, io, thread};

mod embedded {
    include!(concat!(env!("OUT_DIR"), "/embedded_files.rs"));
}

const STORAGE_DIRECTORIES: [&str; 5] = [
    "storage/app",
    "storage/logs",
    "storage/framework/cache",
    "storage/framework/sessions",
    "storage/framework/views",
];

struct SupervisedWorker {
    arg: &'static str,
    child: Option<Child>,
}

/// Keeps background worker processes (`queue:work`, `reverb:start`, and `schedule:run` loop)
/// alive while the standalone server runs, auto-restarting any crashed worker and stopping all
/// when dropped.
#[derive(Default)]
pub struct WorkerGuard {
    workers: Arc<Mutex<Vec<SupervisedWorker>>>,
    stop: Arc<AtomicBool>,
}

impl std::fmt::Debug for WorkerGuard {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("WorkerGuard").field("stop", &self.stop).finish_non_exhaustive()
    }
}

impl Drop for WorkerGuard {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
        if let Ok(mut workers) = self.workers.lock() {
            let active = workers.iter().filter(|w| w.child.is_some()).count();
            if active > 0 {
                println!("[standalone] stopping {active} background worker(s)...");
            }
            for worker in workers.iter_mut() {
                if let Some(mut child) = worker.child.take() {
                    let _ = child.kill();
                    let _ = child.wait();
                }
            }
        }
    }
}

/// Unpacks the embedded files beside the executable when the working directory is not a built
/// project. Does nothing in debug builds, or when run from a project that has built assets.
pub fn prepare() -> io::Result<WorkerGuard> {
    if !embedded::FILES.is_empty() && !Path::new("public/build/manifest.json").is_file() {
        let executable = env::current_exe()?;
        let home = executable.parent().expect("an executable has a parent directory");
        env::set_current_dir(home)?;

        for (relative, contents) in embedded::FILES {
            write_if_changed(Path::new(relative), contents)?;
        }
        for directory in STORAGE_DIRECTORIES {
            fs::create_dir_all(directory)?;
        }

        let first_run = !Path::new(".env").exists();
        if first_run {
            fs::write(".env", default_env())?;
        }

        if env::args().len() == 1 && (first_run || has_pending_migrations(&executable)) {
            migrate(&executable);
        }
    }

    if !cfg!(debug_assertions) && env::args().len() == 1 {
        return Ok(start_workers());
    }

    Ok(WorkerGuard::default())
}

fn start_workers() -> WorkerGuard {
    let guard = WorkerGuard::default();
    let Ok(executable) = env::current_exe() else {
        return guard;
    };

    let mut initial = Vec::new();
    initial.push(spawn_supervised(&executable, "queue:work", false));

    if has_reverb_credentials() {
        initial.push(spawn_supervised(&executable, "reverb:start", false));
    } else {
        eprintln!("[standalone] skipped reverb:start (set REVERB_APP_ID, REVERB_APP_KEY, REVERB_APP_SECRET)");
    }

    if let Ok(mut workers) = guard.workers.lock() {
        *workers = initial;
    }

    // Status checker / supervisor loop: auto-restarts crashed workers without stopping the server.
    let check_secs = read_duration_secs("WORKER_CHECK_INTERVAL", 60);
    println!("[standalone] started worker supervisor (check every {check_secs}s)");
    let workers_ref = Arc::clone(&guard.workers);
    let stop_watch = Arc::clone(&guard.stop);
    let watch_exe = executable.clone();
    thread::spawn(move || {
        while !stop_watch.load(Ordering::Relaxed) {
            if !sleep_interruptible(&stop_watch, check_secs) {
                return;
            }
            if let Ok(mut workers) = workers_ref.lock() {
                for worker in workers.iter_mut() {
                    let exited = match worker.child.as_mut() {
                        Some(child) => match child.try_wait() {
                            Ok(Some(status)) => {
                                eprintln!("[standalone] {} exited ({status}), restarting...", worker.arg);
                                true
                            }
                            Ok(None) => false,
                            Err(err) => {
                                eprintln!("[standalone] {} status check failed ({err}), restarting...", worker.arg);
                                true
                            }
                        },
                        None => true,
                    };
                    if exited && !stop_watch.load(Ordering::Relaxed) {
                        *worker = spawn_supervised(&watch_exe, worker.arg, true);
                    }
                }
            }
        }
    });

    let schedule_secs = read_duration_secs("SCHEDULE_INTERVAL", 60);
    println!("[standalone] started schedule:run loop (every {schedule_secs}s)");
    let stop = Arc::clone(&guard.stop);
    let sched_exe = executable;
    thread::spawn(move || {
        while !stop.load(Ordering::Relaxed) {
            println!("[standalone] executing schedule:run");
            match Command::new(&sched_exe).arg("schedule:run").status() {
                Ok(status) if !status.success() => {
                    eprintln!("[standalone] schedule:run exited with {status}");
                }
                Err(err) => eprintln!("[standalone] failed to run schedule:run: {err}"),
                _ => {}
            }
            if !sleep_interruptible(&stop, schedule_secs) {
                return;
            }
        }
    });

    guard
}

fn sleep_interruptible(stop: &AtomicBool, total_secs: u64) -> bool {
    for _ in 0..total_secs.max(1) {
        if stop.load(Ordering::Relaxed) {
            return false;
        }
        thread::sleep(Duration::from_secs(1));
    }
    !stop.load(Ordering::Relaxed)
}

/// Parses `<number>[s|m|h|d]` (e.g. `30s`, `1m`, `1h`, `1d`, or `60`) from process env or `.env`.
fn read_duration_secs(key: &str, default_secs: u64) -> u64 {
    let raw = env::var(key).ok().filter(|v| !v.trim().is_empty()).or_else(|| {
        fs::read_to_string(".env").ok().and_then(|text| {
            text.lines()
                .filter_map(|l| l.trim().split_once('='))
                .find(|(k, _)| k.trim() == key)
                .map(|(_, v)| v.trim().trim_matches('"').trim_matches('\'').to_owned())
        })
    });
    let Some(val) = raw else {
        return default_secs;
    };
    let s = val.trim().to_ascii_lowercase();
    let (num_str, mult) = if let Some(n) = s.strip_suffix('d') {
        (n, 86_400)
    } else if let Some(n) = s.strip_suffix('h') {
        (n, 3600)
    } else if let Some(n) = s.strip_suffix('m') {
        (n, 60)
    } else if let Some(n) = s.strip_suffix('s') {
        (n, 1)
    } else {
        (s.as_str(), 1)
    };
    num_str
        .trim()
        .parse::<u64>()
        .ok()
        .filter(|&n| n > 0)
        .map_or(default_secs, |n| n.saturating_mul(mult))
}

fn spawn_supervised(executable: &Path, arg: &'static str, restart: bool) -> SupervisedWorker {
    match Command::new(executable).arg(arg).spawn() {
        Ok(child) => {
            let action = if restart { "restarted" } else { "started" };
            println!("[standalone] {action} {arg} (pid {})", child.id());
            SupervisedWorker {
                arg,
                child: Some(child),
            }
        }
        Err(err) => {
            eprintln!("[standalone] failed to start {arg}: {err}");
            SupervisedWorker { arg, child: None }
        }
    }
}

fn has_reverb_credentials() -> bool {
    let env_text = fs::read_to_string(".env").unwrap_or_default();
    let has = |key: &str| {
        env::var(key).is_ok_and(|v| !v.trim().is_empty())
            || env_text
                .lines()
                .filter_map(|l| l.trim().split_once('='))
                .any(|(k, v)| k.trim() == key && !v.trim().trim_matches('"').is_empty())
    };
    has("REVERB_APP_ID") && has("REVERB_APP_KEY") && has("REVERB_APP_SECRET")
}

fn has_pending_migrations(executable: &Path) -> bool {
    let Ok(output) = Command::new(executable).arg("migrate:status").output() else {
        return true;
    };
    if !output.status.success() {
        return true;
    }
    String::from_utf8_lossy(&output.stdout).to_ascii_lowercase().contains("pending")
}

fn write_if_changed(relative: &Path, contents: &[u8]) -> io::Result<()> {
    if fs::read(relative).is_ok_and(|existing| existing == contents) {
        return Ok(());
    }
    if let Some(parent) = relative.parent() {
        fs::create_dir_all(parent)?;
    }
    fs::write(relative, contents)
}

fn migrate(executable: &Path) {
    let migrated = Command::new(executable)
        .args(["migrate", "--force"])
        .status()
        .is_ok_and(|status| status.success());
    if !migrated {
        eprintln!("warning: could not migrate the database; run `{} migrate --force`", executable.display());
    }
}

fn default_env() -> String {
    format!(
        "APP_NAME=\"Neural Fretboard\"\n\
         APP_ENV=production\n\
         APP_DEBUG=false\n\
         APP_KEY=base64:{}\n\
         APP_URL=http://127.0.0.1:8000\n\
         \n\
         APP_LOCALE=en\n\
         APP_FALLBACK_LOCALE=en\n\
         \n\
         LOG_CHANNEL=stderr\n\
         LOG_LEVEL=info\n\
         \n\
         DB_CONNECTION=sqlite\n\
         DATABASE_URL=sqlite://storage/app/database.sqlite?mode=rwc\n\
         \n\
         SESSION_DRIVER=database\n\
         SESSION_LIFETIME=120\n\
         SESSION_TABLE=sessions\n\
         CACHE_STORE=database\n\
         QUEUE_CONNECTION=database\n\
         \n\
         BROADCAST_CONNECTION=reverb\n\
         REVERB_APP_ID=guitar-rust\n\
         REVERB_APP_KEY=guitar-rust-key\n\
         REVERB_APP_SECRET=guitar-rust-secret\n\
         REVERB_HOST=127.0.0.1\n\
         REVERB_PORT=8080\n\
         REVERB_SCHEME=http\n\
         \n\
         INERTIA_SSR=false\n\
         \n\
         WORKER_CHECK_INTERVAL=1m\n\
         SCHEDULE_INTERVAL=1m\n\
         \n\
         SERVER_HOST=127.0.0.1\n\
         SERVER_PORT=8000\n",
        base64(&random_key())
    )
}

fn random_key() -> [u8; 32] {
    let mut key = [0u8; 32];
    for chunk in key.chunks_mut(8) {
        // `RandomState` is seeded from the operating system's random number generator.
        let mut hasher = RandomState::new().build_hasher();
        hasher.write_u128(std::time::UNIX_EPOCH.elapsed().map_or(0, |elapsed| elapsed.as_nanos()));
        chunk.copy_from_slice(&hasher.finish().to_le_bytes());
    }
    key
}

fn base64(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut encoded = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let block = chunk.iter().enumerate().fold(0u32, |acc, (i, byte)| acc | u32::from(*byte) << (16 - 8 * i));
        for i in 0..4 {
            if i <= chunk.len() {
                encoded.push(char::from(ALPHABET[(block >> (18 - 6 * i) & 63) as usize]));
            } else {
                encoded.push('=');
            }
        }
    }
    encoded
}
