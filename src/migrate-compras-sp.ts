import { AppDataSource } from "./data-source";
import * as fs from "fs";
import * as path from "path";

async function main() {
    try {
        await AppDataSource.initialize();
        const sqlPath = path.join(__dirname, "..", "database", "compras_sp_registrar.sql");
        const raw = fs.readFileSync(sqlPath, "utf8");

        const batches = raw
            .split(/^\s*GO\s*$/gim)
            .map((b) => b.trim())
            .filter(Boolean);

        for (const batch of batches) {
            await AppDataSource.query(batch);
        }

        console.log("sp_Compra_Registrar actualizado correctamente.");
    } catch (e) {
        console.error(e);
        process.exitCode = 1;
    } finally {
        await AppDataSource.destroy();
    }
}

main();
