use laravel::db::Transaction;

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .create("saved_looks", |table| {
            table.id();
            table.string("name");
            table.string("category").default("custom");
            table.text("config_json");
            table.timestamps();
        })
        .await
}
