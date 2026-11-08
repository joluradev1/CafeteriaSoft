import { AppDataSource } from './data-source';

async function check() {
    await AppDataSource.initialize();
    
    const columns = await AppDataSource.query("SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Usuarios'");
    console.log("Usuarios columns:", columns.map((c:any) => c.COLUMN_NAME));
    
    process.exit();
}
check();
