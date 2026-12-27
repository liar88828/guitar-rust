use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

#[model]
pub struct SavedLook {
    pub id: u64,
    pub name: String,
    #[default]
    pub category: String,
    pub config_json: String,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

#[factory(SavedLook)]
pub struct SavedLookFactory;

impl SavedLookFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<SavedLook> {
        create!(SavedLook {
            name: fake.words(2),
            category: "custom",
            config_json: r#"{"presetId":"default","guitarBody":"superstrat"}"#,
        })
    }
}
