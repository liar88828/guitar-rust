use app::models::{SavedLook, Song};
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_studio_page_renders_on_root_and_3d_guitar(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Studio")
        .has("savedSongs")
        .has("savedLooks")
        .equals("initialMode", "create");

    app.get("/3d-guitar?mode=learn")
        .await
        .assert_ok()
        .assert_inertia()
        .component("Studio")
        .equals("initialMode", "learn");
}

#[laravel::test]
async fn songs_can_be_created_listed_and_deleted(app: Application) -> laravel::Result<()> {
    let response = app
        .post("/api/songs")
        .json(json!({
            "title": "Test Riff",
            "artist": "Studio User",
            "bpm": 128,
            "duration_ms": 6000,
            "tuning": "E A D G B E",
            "notes_json": r#"[{"id":"n1","string":6,"fret":0,"timeMs":0,"durationMs":400}]"#
        }))
        .await;

    response.assert_created();
    let created = response.json();
    let id = created["id"].as_u64().expect("song id");

    let song = Song::find_or_fail(id).await?;
    assert_eq!(song.title, "Test Riff");
    assert_eq!(song.bpm, 128);

    app.get("/api/songs").await.assert_ok();

    app.delete(format!("/api/songs/{id}")).await.assert_no_content();

    app.assert_model_missing(&song).await;

    Ok(())
}

#[laravel::test]
async fn songs_reject_invalid_notes_json(app: Application) {
    app.post("/api/songs")
        .json(json!({
            "title": "Broken Riff",
            "bpm": 120,
            "duration_ms": 4000,
            "tuning": "E A D G B E",
            "notes_json": "not-json"
        }))
        .await
        .assert_status(422)
        .assert_invalid(&["notes_json"]);
}

#[laravel::test]
async fn looks_can_be_created_listed_and_deleted(app: Application) -> laravel::Result<()> {
    let response = app
        .post("/api/looks")
        .json(json!({
            "name": "Cyber Green",
            "category": "custom",
            "config_json": r##"{"presetId":"stage","noteColor":"#aaff00"}"##
        }))
        .await;

    response.assert_created();
    let created = response.json();
    let id = created["id"].as_u64().expect("look id");

    let look = SavedLook::find_or_fail(id).await?;
    assert_eq!(look.name, "Cyber Green");

    app.get("/api/looks").await.assert_ok();

    app.delete(format!("/api/looks/{id}")).await.assert_no_content();

    app.assert_model_missing(&look).await;

    Ok(())
}
