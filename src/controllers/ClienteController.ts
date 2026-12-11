import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { Cliente } from "../entities/Cliente"; // Asegúrate de tener esta entidad

export class ClienteController {
    
    static buscar = async (req: Request, res: Response) => {
        try {
            const q = String(req.query.q || "").trim();
            const like = `%${q}%`;
            const clientes = await AppDataSource.query(
                `SELECT TOP 40
                    Id,
                    Cedula_Rif AS Cedula,
                    Nombre,
                    ISNULL(Telefono, '') AS Telefono,
                    ISNULL(Direccion, '') AS Direccion
                 FROM Clientes
                 WHERE (@0 = '%%')
                    OR Nombre LIKE @0
                    OR Cedula_Rif LIKE @0
                    OR ISNULL(Telefono, '') LIKE @0
                 ORDER BY Nombre ASC`,
                [like]
            );
            return res.json(clientes || []);
        } catch (error: any) {
            console.error("Error buscando clientes:", error?.message);
            return res.status(500).json({ message: "Error al buscar clientes", error: error?.message });
        }
    };

    static getByCedula = async (req: Request, res: Response) => {
        const { cedula } = req.params;
        try {
            const repo = AppDataSource.getRepository(Cliente);
            // Buscamos ignorando espacios
            const cliente = await repo.findOneBy({ Cedula: cedula.trim() });
    
            if (!cliente) {
                return res.status(404).json({ message: "No existe" });
            }
    
            res.json(cliente);
        } catch (error) {
            res.status(500).json({ message: "Error", error });
        }
    };
}
