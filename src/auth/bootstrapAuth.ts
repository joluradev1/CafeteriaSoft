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

export async function bootstrapAuth() {
    try {
        await ensureAdminUser();
    } catch (err: any) {
        console.error("Bootstrap auth falló:", err?.message || err);
    }
}

