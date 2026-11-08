import { AppDataSource } from "./data-source";

async function run() {
    try {
        await AppDataSource.initialize();
        await AppDataSource.query(`
            IF COL_LENGTH('dbo.SesionesCaja', 'DetalleCierre') IS NULL
            BEGIN
                ALTER TABLE dbo.SesionesCaja ADD DetalleCierre NVARCHAR(MAX) NULL;
                PRINT 'Columna DetalleCierre agregada.';
            END
        `);
        console.log("Migration DetalleCierre OK");
        process.exit(0);
    } catch (e: any) {
        console.error("Migration error:", e?.message || e);
        process.exit(1);
    }
}

run();
