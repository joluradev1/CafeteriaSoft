import { AppDataSource } from "./data-source";

async function main() {
    try {
        await AppDataSource.initialize();
        const res = await AppDataSource.query(`EXEC sp_helptext 'sp_Venta_Registrar'`);
        res.forEach((r: any) => console.log(r.Text));
    } catch (e) {
        console.error(e);
    } finally {
        await AppDataSource.destroy();
    }
}
main();
