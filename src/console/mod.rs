mod check_run;
mod env_check;
mod hello;
mod inspire;

use laravel::schedule::{self, Schedule};

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule
        .call(async || {
            let crash_flag = std::path::Path::new("storage/framework/crash_schedule.flag");
            if crash_flag.exists() {
                let _ = std::fs::remove_file(crash_flag);
                eprintln!("[demo] simulating schedule:run crash (exit 1)!");
                std::process::exit(1);
            }
            println!("hello from schedule");
            tracing::info!("hello from schedule");
        })
        .every_minute();
}
