use laravel::prelude::*;
use serde_json::json;

use crate::events::HelloReverb;
use crate::http::handlers::{saved_looks, songs};
use crate::jobs::{CrashQueueJob, HelloQueueJob};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));
    route.post("/hello", async || -> laravel::Result<Json<serde_json::Value>> {
        HelloQueueJob {
            message: "hello from queue".to_owned(),
        }
        .dispatch()
        .await?;
        HelloReverb {
            message: "hello from reverb".to_owned(),
        }
        .dispatch()
        .await?;
        Ok(Json(json!({ "status": "dispatched" })))
    });

    route.get("/demo/work", async || -> laravel::Result<Json<serde_json::Value>> {
        HelloQueueJob {
            message: "hello from queue (working!)".to_owned(),
        }
        .dispatch()
        .await?;
        HelloReverb {
            message: "hello from reverb (working!)".to_owned(),
        }
        .dispatch()
        .await?;
        let schedule_ok = std::env::current_exe()
            .and_then(|exe| std::process::Command::new(exe).arg("schedule:run").status())
            .is_ok_and(|s| s.success());
        Ok(Json(json!({
            "queue": "dispatched (check terminal for 'hello from queue (working!)')",
            "reverb": "dispatched (check terminal for 'hello from reverb (working!)')",
            "schedule": if schedule_ok { "executed" } else { "failed" }
        })))
    });

    route.get("/demo/crash-queue", async || -> laravel::Result<Json<serde_json::Value>> {
        CrashQueueJob.dispatch().await?;
        Ok(Json(json!({
            "status": "dispatched",
            "effect": "queue:work will exit(1) and SupervisedWorker will auto-restart it"
        })))
    });

    route.get("/demo/crash-schedule", async || -> laravel::Result<Json<serde_json::Value>> {
        let _ = std::fs::create_dir_all("storage/framework");
        std::fs::write("storage/framework/crash_schedule.flag", b"1")?;
        Ok(Json(json!({
            "status": "armed",
            "effect": "next schedule:run will exit(1) once, log the error, and recover on the following tick"
        })))
    });

    route.get("/songs", songs::index);
    route.post("/songs", songs::store);
    route.delete("/songs/{song}", songs::destroy);

    route.get("/looks", saved_looks::index);
    route.post("/looks", saved_looks::store);
    route.delete("/looks/{saved_look}", saved_looks::destroy);
}
