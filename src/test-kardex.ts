import { AppDataSource } from './data-source';

async function testKardex() {
    await AppDataSource.initialize();
    console.log("Conectado");
    
    // Buscar un artículo con movimientos de auditoria
    const arts = await AppDataSource.query("SELECT DISTINCT EntidadId FROM AuditoriaAcciones WHERE Entidad = 'Articulos'");
    
    if (arts.length === 0) {
        console.log("No hay auditoria");
        process.exit();
    }
    
    const id = arts[0].EntidadId;
    console.log("Probando con ArticuloId:", id);
    
    const kardex = await AppDataSource.query("EXEC sp_Kardex_Articulo @0", [id]);
    console.log("Kardex rows:", kardex.length);
    console.dir(kardex[0], { depth: null });
    
    const aud = await AppDataSource.query(`
        SELECT COALESCE(a.Usuario, u.Usuario) as Usuario, a.Accion, a.Fecha, a.PayloadJson
        FROM AuditoriaAcciones a
        LEFT JOIN Usuarios u ON a.UsuarioId = u.Id
        WHERE a.Entidad = 'Articulos' AND a.EntidadId = @0
    `, [id]);
    console.log("Auditoria rows:", aud.length);
    console.dir(aud[0], { depth: null });
    
    process.exit();
}

testKardex();
