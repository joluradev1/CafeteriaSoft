import { AppDataSource } from '../src/data-source';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
    try {
        await AppDataSource.initialize();
        const sql = fs.readFileSync(path.join(__dirname, '../database/notificaciones_gerente_migration.sql'), 'utf-8');
        // Clean out GO
        const cleanSql = sql.replace(/\bGO\b/gi, '');
        await AppDataSource.query(cleanSql);
        console.log("Migration executed successfully!");
        process.exit(0);
    } catch (e: any) {
        console.error("Migration error:", e?.message || e);
        process.exit(1);
    }
}

main();
