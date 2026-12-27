use std::env;
use std::fs;
use std::process::Command;
use std::time::{Duration, Instant};

use laravel::console::{Console, command};

use crate::events::HelloReverb;
use crate::jobs::HelloQueueJob;

const QUEUE_STAMP_PATH: &str = "storage/framework/queue_last_run";

/// Manually check and trigger queue, schedule, and reverb (`--queue`, `--schedule`, `--reverb`).
#[command("check:run")]
async fn check_run(
    console: &mut Console,
    #[arg(long)] queue: bool,
    #[arg(long)] schedule: bool,
    #[arg(long)] reverb: bool,
) -> laravel::Result<u8> {
    let run_all = !queue && !schedule && !reverb;
    let mut exit_code = 0;
    let mut rows: Vec<[String; 3]> = Vec::new();

    if run_all || queue {
        let before = fs::read_to_string(QUEUE_STAMP_PATH).ok();
        HelloQueueJob {
            message: "hello from queue".to_owned(),
        }
        .dispatch()
        .await?;

        let deadline = Instant::now() + Duration::from_millis(2500);
        let mut executed = false;
        while Instant::now() < deadline {
            if fs::read_to_string(QUEUE_STAMP_PATH).ok().is_some_and(|after| Some(after) != before) {
                executed = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(100));
        }

        if executed {
            rows.push([
                "queue".to_owned(),
                "OK".to_owned(),
                "HelloQueueJob executed by queue:work".to_owned(),
            ]);
        } else {
            exit_code = 1;
            rows.push([
                "queue".to_owned(),
                "FAIL".to_owned(),
                "Dispatched, but no queue:work processed it within 2.5s".to_owned(),
            ]);
        }
    }

    if run_all || schedule {
        match env::current_exe().and_then(|exe| Command::new(exe).arg("schedule:run").output()) {
            Ok(out) if out.status.success() => {
                rows.push([
                    "schedule".to_owned(),
                    "OK".to_owned(),
                    "schedule:run executed (hello from schedule)".to_owned(),
                ]);
            }
            Ok(out) => {
                exit_code = 1;
                rows.push([
                    "schedule".to_owned(),
                    "FAIL".to_owned(),
                    format!("schedule:run exited with {}", out.status),
                ]);
            }
            Err(err) => {
                exit_code = 1;
                rows.push(["schedule".to_owned(), "FAIL".to_owned(), err.to_string()]);
            }
        }
    }

    if run_all || reverb {
        HelloReverb {
            message: "hello from reverb".to_owned(),
        }
        .dispatch()
        .await?;
        rows.push([
            "reverb".to_owned(),
            "OK".to_owned(),
            "HelloReverb dispatched (hello from reverb)".to_owned(),
        ]);
    }

    console.table(["Check", "Status", "Detail"], rows);

    Ok(exit_code)
}
