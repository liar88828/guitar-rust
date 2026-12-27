use laravel::prelude::*;
use serde_json::json;

use crate::http::handlers::{saved_looks, songs};

pub fn routes(route: &mut Router) {
    route.get("/version", async || Json(json!({ "laravel": laravel::VERSION })));

    route.get("/songs", songs::index);
    route.post("/songs", songs::store);
    route.delete("/songs/{song}", songs::destroy);

    route.get("/looks", saved_looks::index);
    route.post("/looks", saved_looks::store);
    route.delete("/looks/{saved_look}", saved_looks::destroy);
}
