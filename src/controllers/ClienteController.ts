import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { Cliente } from "../entities/Cliente"; // Asegúrate de tener esta entidad

export class ClienteController {
    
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
