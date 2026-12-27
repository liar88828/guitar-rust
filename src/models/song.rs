use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

#[model]
pub struct Song {
    pub id: u64,
    pub title: String,
    pub artist: Option<String>,
    #[default]
    pub bpm: i64,
    pub duration_ms: i64,
    #[default]
    pub tuning: String,
    pub notes_json: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(Song)]
pub struct SongFactory;

impl SongFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Song> {
        create!(Song {
            title: fake.words(2),
            artist: Some(fake.name()),
            bpm: 120,
            duration_ms: 8000,
            tuning: "E A D G B E",
            notes_json: r#"[{"string":6,"fret":0,"timeMs":0,"durationMs":500},{"string":5,"fret":2,"timeMs":500,"durationMs":500}]"#,
        })
    }
}
