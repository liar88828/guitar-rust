use laravel::event::{Event, listener};

use crate::events::{ExampleEvent, HelloReverb};

#[listener]
pub async fn handle_example(event: Event<ExampleEvent>) {
    tracing::info!(id = event.id, "Example event received");
}

#[listener]
pub async fn handle_hello_reverb(event: Event<HelloReverb>) {
    println!("{}", event.message);
    tracing::info!("{}", event.message);
}
