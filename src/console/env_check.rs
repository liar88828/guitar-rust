use std::collections::HashMap;
use std::path::PathBuf;
use std::{env, fs};

use laravel::console::{Console, command};

const REQUIRED_ENV: &[&str] = &[
    "APP_NAME",
    "APP_ENV",
    "APP_KEY",
    "APP_URL",
    "DB_CONNECTION",
    "DATABASE_URL",
    "SESSION_DRIVER",
    "CACHE_STORE",
    "QUEUE_CONNECTION",
];

const OPTIONAL_ENV: &[&str] = &[
    "APP_DEBUG",
    "APP_LOCALE",
    "APP_FALLBACK_LOCALE",
    "LOG_CHANNEL",
    "LOG_LEVEL",
    "INERTIA_SSR",
    "WORKER_CHECK_INTERVAL",
    "SCHEDULE_INTERVAL",
    "SERVER_HOST",
    "SERVER_PORT",
];

/// Check `.env` location and report which required or optional environment variables are declared or missing.
#[command("check:env")]
async fn check_env(console: &mut Console) -> u8 {
    let env_path = env::current_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join(".env");

    if env_path.is_file() {
        console.line(format!("Env file: {} (found)", env_path.display()));
    } else {
        console.warn(format!("Env file: {} (not found)", env_path.display()));
    }

    let file_vars = parse_env_file(&env_path);
    let mut missing_required = Vec::new();
    let mut rows: Vec<[String; 4]> = Vec::new();

    for &key in REQUIRED_ENV {
        match resolve_var(key, &file_vars) {
            Some(val) => {
                let shown = if key == "APP_KEY" { "<set>" } else { val.as_str() };
                rows.push(["required".to_owned(), key.to_owned(), "OK".to_owned(), shown.to_owned()]);
            }
            None => {
                missing_required.push(key);
                rows.push(["required".to_owned(), key.to_owned(), "MISSING".to_owned(), String::new()]);
            }
        }
    }

    for &key in OPTIONAL_ENV {
        match resolve_var(key, &file_vars) {
            Some(val) => rows.push(["optional".to_owned(), key.to_owned(), "OK".to_owned(), val]),
            None => rows.push(["optional".to_owned(), key.to_owned(), "UNSET".to_owned(), String::new()]),
        }
    }

    console.table(["Scope", "Variable", "Status", "Value"], rows);

    if missing_required.is_empty() {
        console.info("All required environment variables are declared.");
        0
    } else {
        console.error(format!(
            "Missing {} required variable(s): {}",
            missing_required.len(),
            missing_required.join(", ")
        ));
        1
    }
}

fn resolve_var(key: &str, file_vars: &HashMap<String, String>) -> Option<String> {
    if let Ok(val) = env::var(key) {
        let trimmed = val.trim();
        if !trimmed.is_empty() {
            return Some(trimmed.to_owned());
        }
    }
    file_vars
        .get(key)
        .map(|v| v.trim())
        .filter(|v| !v.is_empty())
        .map(str::to_owned)
}

fn parse_env_file(path: &PathBuf) -> HashMap<String, String> {
    let mut map = HashMap::new();
    let Ok(contents) = fs::read_to_string(path) else {
        return map;
    };
    for raw in contents.lines() {
        let line = raw.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if let Some((k, v)) = line.split_once('=') {
            let key = k.trim().to_owned();
            let val = v.trim().trim_matches('"').trim_matches('\'').to_owned();
            map.insert(key, val);
        }
    }
    map
}
