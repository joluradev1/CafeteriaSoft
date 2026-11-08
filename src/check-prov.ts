import { AppDataSource } from './data-source';

async function run() {
    await AppDataSource.initialize();
    
    const p = await AppDataSource.query("SELECT TOP 1 * FROM Proveedores");
    console.log("Proveedores:", p);

    process.exit();
}

run();
