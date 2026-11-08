import dotenv from "dotenv";
dotenv.config();

import dns from "dns";
try {
    dns.setDefaultResultOrder("ipv4first");
} catch {}

import express from "express";
import cors from "cors";
import morgan from "morgan";
import { AppDataSource } from "./data-source";
import routes from "./routes";
import { bootstrapAuth } from "./auth/bootstrapAuth";
import { iniciarBCVScheduler } from "./jobs/bcvScheduler";
import { asegurarEsquemaCompras } from "./ensure-schema";

const app = express();

// Middlewares
app.use(cors());
app.use(morgan("dev"));
app.use(express.json());

app.use("/api", routes);

// Iniciar servidor Express
const PORT = Number(process.env.PORT) || 4000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`🚀 Servidor corriendo en la red en el puerto ${PORT}`);
});

// Conexión a BD
AppDataSource.initialize()
    .then(async () => {
        console.log("✅ Base de datos conectada correctamente");
        await asegurarEsquemaCompras();
        bootstrapAuth();
        iniciarBCVScheduler();
    })
    .catch((error) => {
        console.error("❌ Error en conexión a BD:", error);
    });

// Ruta de prueba
app.get("/", (req, res) => {
    res.json({ mensaje: "API de Ventas Activa", dbConectada: AppDataSource.isInitialized });
});

// Prevenir caídas del proceso por errores no capturados
process.on('uncaughtException', (err) => {
    console.error('⚠️ [CRITICAL] Error no capturado en servidor (uncaughtException):', err);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('⚠️ [WARNING] Promesa no manejada (unhandledRejection):', reason);
});