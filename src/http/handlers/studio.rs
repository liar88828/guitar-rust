use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::models::{SavedLook, Song};

#[laravel::query]
pub struct StudioQuery {
    #[default = "create".to_string()]
    pub mode: String,
}

pub async fn show(Query(query): Query<StudioQuery>) -> laravel::Result<Page> {
    let saved_songs = Song::query().order_by(Song::id.desc()).get().await?;
    let saved_looks = SavedLook::query().order_by(SavedLook::id.desc()).get().await?;

    let initial_mode = match query.mode.as_str() {
        "learn" | "compose" | "create" => query.mode,
        _ => "create".to_string(),
    };

    Ok(inertia::render(
        "Studio",
        props! {
            savedSongs => saved_songs,
            savedLooks => saved_looks,
            initialMode => initial_mode,
        },
    ))
}
