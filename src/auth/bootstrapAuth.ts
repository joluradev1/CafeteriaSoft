import bcrypt from "bcrypt";
import { AppDataSource } from "../data-source";
import { Usuario } from "../entities/Usuario";

async function ensureAdminUser() {
    const usuariosCount = await AppDataSource.getRepository(Usuario).count();
    if (usuariosCount > 0) return;

    const bootstrapUser = String(process.env.BOOTSTRAP_ADMIN_USER || "admin").trim();
    const bootstrapPass = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || "admin123");

    const adminRole = await AppDataSource.query(`SELECT TOP 1 Id FROM Roles WHERE Nombre = 'ADMIN'`);
    if (!adminRole?.length) {
        console.warn("Bootstrap auth: no existe el rol ADMIN en la BD (ejecuta database/auth_roles.sql).");
        return;
    }
    const adminRoleId = adminRole[0].Id as number;

    const passwordHash = await bcrypt.hash(bootstrapPass, 10);
    const userRepo = AppDataSource.getRepository(Usuario);
    const user = userRepo.create({
        Usuario: bootstrapUser,
        PasswordHash: passwordHash,
        Activo: true,
    });

    const saved = await userRepo.save(user);

    await AppDataSource.query(
        `INSERT INTO UsuariosRoles(UsuarioId, RolId) VALUES (@0, @1)`,
        [saved.Id, adminRoleId]
    );

    console.warn(
        "Bootstrap auth: creado usuario ADMIN inicial. Recomendado cambiar contraseña en Configuración.",
        {
            usuario: bootstrapUser,
            password: bootstrapPass,
        }
    );
}

async function ensureMasterUser() {
    // 1. Asegurar rol MASTER
    let masterRole = await AppDataSource.query(`SELECT TOP 1 Id FROM Roles WHERE UPPER(Nombre) = 'MASTER'`);
    let masterRoleId: number;
    if (!masterRole?.length) {
        const ins = await AppDataSource.query(
            `INSERT INTO Roles (Nombre) OUTPUT INSERTED.Id VALUES ('MASTER')`
        );
        masterRoleId = Number(ins[0].Id);
    } else {
        masterRoleId = Number(masterRole[0].Id);
    }

    // 2. Asignar todos los permisos existentes al rol MASTER
    await AppDataSource.query(
        `INSERT INTO RolesPermisos (RolId, PermisoId)
         SELECT @0, p.Id
         FROM Permisos p
         WHERE NOT EXISTS (
             SELECT 1 FROM RolesPermisos rp WHERE rp.RolId = @0 AND rp.PermisoId = p.Id
         )`,
        [masterRoleId]
    );

    // 3. Asegurar usuario MASTER con clave por defecto si no existe
    const masterUserRows = await AppDataSource.query(`SELECT TOP 1 Id FROM Usuarios WHERE UPPER(Usuario) = 'MASTER'`);
    let masterUserId: number;
    if (!masterUserRows?.length) {
        const masterPass = String(process.env.MASTER_DEFAULT_PASSWORD || "ja23082008*");
        const passwordHash = await bcrypt.hash(masterPass, 10);
        const insUser = await AppDataSource.query(
            `INSERT INTO Usuarios (Usuario, NombreCompleto, PasswordHash, Activo)
             OUTPUT INSERTED.Id
             VALUES ('MASTER', 'SUPER USUARIO MASTER', @0, 1)`,
            [passwordHash]
        );
        masterUserId = Number(insUser[0].Id);
    } else {
        masterUserId = Number(masterUserRows[0].Id);
        await AppDataSource.query(`UPDATE Usuarios SET Activo = 1 WHERE Id = @0`, [masterUserId]);
    }

    // 4. Vincular usuario MASTER con rol MASTER (y ADMIN si existe)
    await AppDataSource.query(
        `IF NOT EXISTS (SELECT 1 FROM UsuariosRoles WHERE UsuarioId = @0 AND RolId = @1)
         INSERT INTO UsuariosRoles (UsuarioId, RolId) VALUES (@0, @1)`,
        [masterUserId, masterRoleId]
    );
    const adminRole = await AppDataSource.query(`SELECT TOP 1 Id FROM Roles WHERE UPPER(Nombre) = 'ADMIN'`);
    if (adminRole?.length) {
        const adminRoleId = Number(adminRole[0].Id);
        await AppDataSource.query(
            `IF NOT EXISTS (SELECT 1 FROM UsuariosRoles WHERE UsuarioId = @0 AND RolId = @1)
             INSERT INTO UsuariosRoles (UsuarioId, RolId) VALUES (@0, @1)`,
            [masterUserId, adminRoleId]
        );
    }
}

export async function bootstrapAuth() {
    try {
        await ensureAdminUser();
        await ensureMasterUser();
    } catch (err: any) {
        console.error("Bootstrap auth falló:", err?.message || err);
    }
}

