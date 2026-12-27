use laravel::prelude::*;

use crate::http::handlers::studio;

pub fn routes(route: &mut Router) {
    route.get("/", studio::show);
    route.get("/3d-guitar", studio::show);

    route.fallback(async || laravel::abort(404));
}
