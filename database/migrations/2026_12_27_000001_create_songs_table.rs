use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("songs", |table| {
            table.id();
            table.string("title");
            table.string("artist").nullable();
            table.integer("bpm").default(120);
            table.integer("duration_ms");
            table.string("tuning").default("E A D G B E");
            table.text("notes_json");
            table.timestamps();
        })
        .await
}
