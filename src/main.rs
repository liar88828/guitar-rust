use std::process::ExitCode;

// mimalloc handles a server's many small, short-lived allocations across threads faster than the system allocator...
#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

fn main() -> ExitCode {
    let _workers = match app::standalone::prepare() {
        Ok(workers) => workers,
        Err(error) => {
            eprintln!("failed to prepare the embedded application files: {error}");
            return ExitCode::FAILURE;
        }
    };
    app::configure().run()
}
