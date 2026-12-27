use laravel::queue::{Queueable, job};

#[derive(Queueable)]
pub struct HelloQueueJob {
    pub message: String,
}

#[job]
impl HelloQueueJob {
    pub async fn handle(self) -> laravel::Result<()> {
        println!("{}", self.message);
        tracing::info!("{}", self.message);
        let _ = std::fs::create_dir_all("storage/framework");
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_nanos());
        let _ = std::fs::write("storage/framework/queue_last_run", stamp.to_string());
        Ok(())
    }
}

#[derive(Queueable)]
pub struct CrashQueueJob;

#[job]
impl CrashQueueJob {
    pub async fn handle(self) -> laravel::Result<()> {
        eprintln!("[demo] CrashQueueJob simulating queue:work crash (exit 1)!");
        std::process::exit(1);
    }
}
