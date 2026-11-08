import { AppDataSource } from './data-source';

async function run() {
    await AppDataSource.initialize();
    
    try {
        const test1 = await AppDataSource.query(`
            SELECT 
                o.Id, 
                o.Nombre, 
                o.Tipo, 
                o.CategoriaId, 
                c.Nombre as CategoriaNombre,
                o.ArticuloId, 
                a.Nombre as ArticuloNombre, 
                a.Precio as ArticuloPrecio
            FROM OfertasPromociones o
            LEFT JOIN Categorias c ON o.CategoriaId = c.Id
            LEFT JOIN Articulos a ON o.ArticuloId = a.Id
        `);
        console.log("Query con a.Precio exitosa:", test1);
    } catch (e: any) {
        console.log("Error con a.Precio:", e.message);
    }

    try {
        const test2 = await AppDataSource.query(`
            SELECT 
                o.Id, 
                o.Nombre, 
                o.Tipo, 
                o.CategoriaId, 
                c.Nombre as CategoriaNombre,
                o.ArticuloId, 
                a.Nombre as ArticuloNombre, 
                a.PrecioVenta as ArticuloPrecio
            FROM OfertasPromociones o
            LEFT JOIN Categorias c ON o.CategoriaId = c.Id
            LEFT JOIN Articulos a ON o.ArticuloId = a.Id
        `);
        console.log("Query con a.PrecioVenta exitosa! count:", test2.length);
    } catch (e: any) {
        console.log("Error con a.PrecioVenta:", e.message);
    }

    process.exit();
}

run();
