import { AppDataSource } from '../src/data-source';

async function main() {
    await AppDataSource.initialize();
    const roles = await AppDataSource.query(`SELECT * FROM Roles`);
    console.log("ROLES:", JSON.stringify(roles, null, 2));

    const permisos = await AppDataSource.query(`SELECT * FROM Permisos`);
    console.log("PERMISOS:", JSON.stringify(permisos, null, 2));

    const rolesPermisos = await AppDataSource.query(`
        SELECT r.Nombre as Rol, p.Codigo as Permiso 
        FROM RolesPermisos rp
        JOIN Roles r ON r.Id = rp.RolId
        JOIN Permisos p ON p.Id = rp.PermisoId
    `);
    console.log("ROLES_PERMISOS:", JSON.stringify(rolesPermisos, null, 2));

    const usuariosRoles = await AppDataSource.query(`
        SELECT u.Usuario, r.Nombre as Rol
        FROM Usuarios u
        LEFT JOIN UsuariosRoles ur ON ur.UsuarioId = u.Id
        LEFT JOIN Roles r ON r.Id = ur.RolId
    `);
    console.log("USUARIOS_ROLES:", JSON.stringify(usuariosRoles, null, 2));

    await AppDataSource.destroy();
}

main().catch(console.error);
