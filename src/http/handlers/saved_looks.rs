use laravel::http::{Created, NoContent};
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::models::SavedLook;

#[laravel::input(fills = SavedLook)]
#[validate(anyone)]
pub struct StoreSavedLook {
    #[validate(required, max_length(80))]
    pub name: String,
    #[validate(required, max_length(32))]
    pub category: String,
    #[validate(required, max_length(50_000))]
    pub config_json: String,
}

pub async fn index() -> laravel::Result<Json<Vec<SavedLook>>> {
    let looks = SavedLook::query().order_by(SavedLook::id.desc()).get().await?;

    Ok(Json(looks))
}

pub async fn store(Valid(input): Valid<StoreSavedLook>) -> laravel::Result<Created<SavedLook>> {
    if serde_json::from_str::<serde_json::Value>(&input.config_json)
        .ok()
        .and_then(|value| value.as_object().cloned())
        .is_none()
    {
        invalid!(config_json => "Look config must be a valid JSON object.");
    }

    let look = create!(SavedLook { ..input }).await?;

    Ok(Created(look))
}

pub async fn destroy(look: SavedLook) -> laravel::Result<NoContent> {
    look.delete().await?;

    Ok(NoContent)
}
