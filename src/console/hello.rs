use laravel::console::{Console, command};

use crate::events::HelloReverb;
use crate::jobs::HelloQueueJob;

/// Dispatch sample queue and reverb hello messages.
#[command("hello:demo")]
async fn hello_demo(console: &mut Console) -> laravel::Result<()> {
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

    console.info("Dispatched hello from queue and hello from reverb.");
    Ok(())
}
