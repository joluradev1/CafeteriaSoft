import "reflect-metadata";
import { DataSource } from "typeorm";
import * as dotenv from "dotenv";
import fs from "fs";
import path from "path";
import sql from "mssql";

dotenv.config();

export interface DbConfig {
    host: string;
    port: number;
    username: string;
    password?: string;
    database: string;
}

export function getDbConfigPaths(): string[] {
    const paths: string[] = [];
    try {
        const exeDir = path.dirname(process.execPath);
        paths.push(path.join(exeDir, "db-config.json"));
    } catch {}
    paths.push(path.join(process.cwd(), "db-config.json"));
    return paths;
}

export function loadDbConfig(): DbConfig {
    // 1. Verificar si existe db-config.json
    for (const p of getDbConfigPaths()) {
        try {
            if (fs.existsSync(p)) {
                const raw = fs.readFileSync(p, "utf-8");
                const parsed = JSON.parse(raw);
                if (parsed && (parsed.database || parsed.host)) {
                    return {
                        host: parsed.host || "127.0.0.1",
                        port: Number(parsed.port) || 1433,
                        username: parsed.username || "dashboard",
                        password: parsed.password || "soporte2308",
                        database: parsed.database || "DB_SJQVTA",
                    };
                }
            }
        } catch {}
    }

    // 2. Fallback a variables de entorno o defaults
    return {
        host: process.env.DB_HOST || "127.0.0.1",
        port: Number(process.env.DB_PORT) || 1433,
        username: process.env.DB_USER || "dashboard",
        password: process.env.DB_PASSWORD || "soporte2308",
        database: process.env.DB_NAME || "DB_SJQVTA",
    };
}

export function saveDbConfigFile(cfg: DbConfig): void {
    const data = JSON.stringify({
        host: cfg.host,
        port: Number(cfg.port) || 1433,
        username: cfg.username,
        password: cfg.password,
        database: cfg.database,
    }, null, 2);

    for (const p of getDbConfigPaths()) {
        try {
            fs.writeFileSync(p, data, "utf-8");
            console.log(`[DB-CONFIG] Configuración guardada en ${p}`);
        } catch (e) {
            console.warn(`[DB-CONFIG] No se pudo escribir en ${p}:`, e);
        }
    }

    // Sincronizar también con .env si existe en el directorio de trabajo
    try {
        const envPath = path.join(process.cwd(), ".env");
        if (fs.existsSync(envPath)) {
            let envContent = fs.readFileSync(envPath, "utf-8");
            envContent = envContent.replace(/^DB_HOST=.*$/m, `DB_HOST=${cfg.host}`);
            envContent = envContent.replace(/^DB_PORT=.*$/m, `DB_PORT=${cfg.port}`);
            envContent = envContent.replace(/^DB_USER=.*$/m, `DB_USER=${cfg.username}`);
            if (cfg.password !== undefined) {
                envContent = envContent.replace(/^DB_PASSWORD=.*$/m, `DB_PASSWORD=${cfg.password}`);
            }
            envContent = envContent.replace(/^DB_NAME=.*$/m, `DB_NAME=${cfg.database}`);
            fs.writeFileSync(envPath, envContent, "utf-8");
        }
    } catch {}
}

export async function testDbConnection(cfg: DbConfig): Promise<{ success: boolean; mensaje: string; databases?: string[] }> {
    try {
        const config: sql.config = {
            user: cfg.username,
            password: cfg.password,
            server: cfg.host,
            port: Number(cfg.port) || 1433,
            database: cfg.database || "master",
            options: {
                encrypt: false,
                trustServerCertificate: true,
            },
            connectionTimeout: 8000,
            requestTimeout: 8000,
        };

        const pool = await new sql.ConnectionPool(config).connect();
        let databases: string[] = [];
        try {
            const result = await pool.request().query("SELECT name FROM sys.databases WHERE name NOT IN ('master', 'tempdb', 'model', 'msdb') ORDER BY name");
            databases = (result.recordset || []).map((r: any) => r.name);
        } catch {}
        await pool.close();

        return {
            success: true,
            mensaje: `Conexión exitosa a SQL Server (${cfg.host}:${cfg.port}) - Base de Datos: ${cfg.database}`,
            databases,
        };
    } catch (err: any) {
        return {
            success: false,
            mensaje: err?.message || "Error al conectar con SQL Server",
        };
    }
}

export async function reconnectDataSource(newConfig: DbConfig): Promise<void> {
    saveDbConfigFile(newConfig);

    if (AppDataSource.isInitialized) {
        try {
            await AppDataSource.destroy();
        } catch (e) {
            console.warn("Aviso al cerrar conexión anterior:", e);
        }
    }

    Object.assign(AppDataSource.options, {
        host: newConfig.host,
        port: Number(newConfig.port) || 1433,
        username: newConfig.username,
        password: newConfig.password,
        database: newConfig.database,
    });

    await AppDataSource.initialize();
}

const initialConfig = loadDbConfig();

export const AppDataSource = new DataSource({
    type: "mssql",
    host: initialConfig.host,
    port: initialConfig.port,
    username: initialConfig.username,
    password: initialConfig.password,
    database: initialConfig.database,
    options: {
        encrypt: false,
        trustServerCertificate: true,
    },
    synchronize: false,
    logging: false,
    entities: [__dirname + "/entities/*.{ts,js}"],
    migrations: [],
    subscribers: [],
    extra: {
        trustServerCertificate: true
    },  
});