use laravel::http::{Created, NoContent};
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::models::Song;

#[laravel::input(fills = Song)]
#[validate(anyone)]
pub struct StoreSong {
    #[validate(required, max_length(160))]
    pub title: String,
    #[validate(max_length(160))]
    pub artist: Option<String>,
    #[validate(required, min_value(30), max_value(300))]
    pub bpm: i64,
    #[validate(required, min_value(500), max_value(3_600_000))]
    pub duration_ms: i64,
    #[validate(required, max_length(40))]
    pub tuning: String,
    #[validate(required, max_length(500_000))]
    pub notes_json: String,
}

pub async fn index() -> laravel::Result<Json<Vec<Song>>> {
    let songs = Song::query().order_by(Song::id.desc()).get().await?;

    Ok(Json(songs))
}

pub async fn store(Valid(input): Valid<StoreSong>) -> laravel::Result<Created<Song>> {
    if serde_json::from_str::<serde_json::Value>(&input.notes_json)
        .ok()
        .and_then(|value| value.as_array().cloned())
        .is_none()
    {
        invalid!(notes_json => "Notes must be a valid JSON array.");
    }

    let song = create!(Song { ..input }).await?;

    Ok(Created(song))
}

pub async fn destroy(song: Song) -> laravel::Result<NoContent> {
    song.delete().await?;

    Ok(NoContent)
}
