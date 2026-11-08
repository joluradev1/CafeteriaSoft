import { AppDataSource } from '../src/data-source';

async function migrate() {
    await AppDataSource.initialize();
    console.log("Conectado a la BD para migración de permisos de cajero...");

    // 1. Crear permiso HISTORIAL_FACTURAS si no existe
    const existePermiso = await AppDataSource.query(`SELECT Id FROM Permisos WHERE Codigo = 'HISTORIAL_FACTURAS'`);
    let historialId: number;
    if (!existePermiso || existePermiso.length === 0) {
        const res = await AppDataSource.query(`
            INSERT INTO Permisos (Codigo, Descripcion) 
            OUTPUT INSERTED.Id
            VALUES ('HISTORIAL_FACTURAS', 'Historial de facturas')
        `);
        historialId = res[0].Id;
        console.log("Permiso HISTORIAL_FACTURAS creado con ID:", historialId);
    } else {
        historialId = existePermiso[0].Id;
        console.log("Permiso HISTORIAL_FACTURAS ya existía con ID:", historialId);
    }

    // 2. Asignar HISTORIAL_FACTURAS a ADMIN
    const adminRole = await AppDataSource.query(`SELECT Id FROM Roles WHERE Nombre = 'ADMIN'`);
    if (adminRole && adminRole.length > 0) {
        const adminId = adminRole[0].Id;
        const yaTiene = await AppDataSource.query(
            `SELECT 1 FROM RolesPermisos WHERE RolId = @0 AND PermisoId = @1`,
            [adminId, historialId]
        );
        if (!yaTiene || yaTiene.length === 0) {
            await AppDataSource.query(
                `INSERT INTO RolesPermisos (RolId, PermisoId) VALUES (@0, @1)`,
                [adminId, historialId]
            );
            console.log("HISTORIAL_FACTURAS asignado al rol ADMIN.");
        }
    }

    // 3. Dejar al rol CAJERO únicamente con el permiso 'VENTAS'
    const cajeroRole = await AppDataSource.query(`SELECT Id FROM Roles WHERE Nombre = 'CAJERO'`);
    const ventasPermiso = await AppDataSource.query(`SELECT Id FROM Permisos WHERE Codigo = 'VENTAS'`);
    if (cajeroRole && cajeroRole.length > 0 && ventasPermiso && ventasPermiso.length > 0) {
        const cajeroId = cajeroRole[0].Id;
        const ventasId = ventasPermiso[0].Id;

        // Eliminar cualquier permiso del cajero que no sea VENTAS
        await AppDataSource.query(
            `DELETE FROM RolesPermisos WHERE RolId = @0 AND PermisoId <> @1`,
            [cajeroId, ventasId]
        );

        // Asegurar que tenga VENTAS
        const tieneVentas = await AppDataSource.query(
            `SELECT 1 FROM RolesPermisos WHERE RolId = @0 AND PermisoId = @1`,
            [cajeroId, ventasId]
        );
        if (!tieneVentas || tieneVentas.length === 0) {
            await AppDataSource.query(
                `INSERT INTO RolesPermisos (RolId, PermisoId) VALUES (@0, @1)`,
                [cajeroId, ventasId]
            );
        }
        console.log("Rol CAJERO configurado ÚNICAMENTE con permiso VENTAS (Cotizaciones).");
    }

    // Verificación final
    const verificacion = await AppDataSource.query(`
        SELECT r.Nombre as Rol, p.Codigo as Permiso
        FROM RolesPermisos rp
        JOIN Roles r ON r.Id = rp.RolId
        JOIN Permisos p ON p.Id = rp.PermisoId
        WHERE r.Nombre = 'CAJERO'
    `);
    console.log("Permisos actuales de CAJERO:", verificacion);

    await AppDataSource.destroy();
    console.log("Migración finalizada con éxito.");
}

migrate().catch(console.error);
