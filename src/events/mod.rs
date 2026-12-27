use laravel::event::Event;

#[derive(Event)]
pub struct ExampleEvent {
    pub id: u64,
}

#[derive(Event)]
#[event(broadcast(public = "studio"))]
pub struct HelloReverb {
    pub message: String,
}
