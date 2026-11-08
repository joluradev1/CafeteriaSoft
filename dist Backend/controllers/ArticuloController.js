"use strict";
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.ArticuloController = void 0;
const data_source_1 = require("../data-source");
const Articulo_1 = require("../entities/Articulo");
const typeorm_1 = require("typeorm");
class ArticuloController {
}
exports.ArticuloController = ArticuloController;
_a = ArticuloController;
ArticuloController.articuloRepository = data_source_1.AppDataSource.getRepository(Articulo_1.Articulo);
ArticuloController.getAll = async (req, res) => {
    const { q } = req.query;
    try {
        let articulos;
        if (q) {
            articulos = await _a.articuloRepository.find({
                where: [
                    { Nombre: (0, typeorm_1.Like)(`%${q}%`) },
                    { Codigo: (0, typeorm_1.Like)(`%${q}%`) }
                ]
            });
        }
        else {
            articulos = await _a.articuloRepository.find();
        }
        res.json(articulos);
    }
    catch (error) {
        res.status(500).json({ mensaje: "Error al obtener artículos", error });
    }
};
// --- MÉTODO MEJORADO: CREAR O EDITAR CON CORRELATIVO ---
ArticuloController.save = async (req, res) => {
    try {
        const repo = data_source_1.AppDataSource.getRepository(Articulo_1.Articulo);
        const { Id, Nombre, Descripcion, CostoCompra, PrecioVenta, EsExento, FechaVencimiento } = req.body;
        let { Codigo } = req.body;
        // 1. Lógica de Código Automático (Si viene vacío o es nuevo)
        if (!Id && (!Codigo || Codigo.trim() === "")) {
            const ultimoArt = await repo.createQueryBuilder("articulo")
                .where("articulo.Codigo LIKE :prefijo", { prefijo: 'ART-%' })
                .orderBy("articulo.Id", "DESC")
                .getOne();
            let nuevoNumero = 1;
            if (ultimoArt) {
                const partes = ultimoArt.Codigo.split('-');
                const ultimoNumero = parseInt(partes[1]);
                nuevoNumero = isNaN(ultimoNumero) ? 1 : ultimoNumero + 1;
            }
            Codigo = `ART-${nuevoNumero.toString().padStart(3, '0')}`;
        }
        // 2. Buscar si existe (Edición) o Instanciar (Nuevo)
        let articulo = (Id && Id > 0) ? await repo.findOneBy({ Id }) : new Articulo_1.Articulo();
        if (!articulo) {
            return res.status(404).json({ message: "Artículo no encontrado para editar" });
        }
        // 3. Mapeo Manual (Garantiza que TypeORM no use valores por defecto erróneos)
        articulo.Codigo = Codigo.toUpperCase().trim();
        articulo.Nombre = Nombre.toUpperCase().trim();
        articulo.Descripcion = Descripcion || "";
        articulo.CostoCompra = Number(CostoCompra);
        articulo.PrecioVenta = Number(PrecioVenta);
        articulo.EsExento = Boolean(EsExento);
        articulo.FechaVencimiento = FechaVencimiento ? new Date(FechaVencimiento) : null;
        const guardado = await repo.save(articulo);
        res.status(Id ? 200 : 210).json(guardado);
    }
    catch (error) {
        console.error("ERROR AL GUARDAR:", error);
        if (error.number === 2627) {
            return res.status(400).json({ message: "El código de barras ya existe en otro artículo" });
        }
        res.status(400).json({ message: "Error al procesar el artículo" });
    }
};
ArticuloController.getInventario = async (req, res) => {
    let { almacenId } = req.query;
    const param = (almacenId === "" || almacenId === undefined) ? null : almacenId;
    try {
        const inventario = await data_source_1.AppDataSource.query("EXEC sp_Reporte_Inventario_Alertas @0", [param]);
        res.json(inventario);
    }
    catch (error) {
        res.status(500).json({ mensaje: "Error al obtener reporte", error });
    }
};
ArticuloController.getGanancias = async (req, res) => {
    try {
        const ganancias = await data_source_1.AppDataSource.query("EXEC sp_Reporte_Ganancias");
        res.json(ganancias);
    }
    catch (error) {
        res.status(500).json({ mensaje: "Error al obtener reporte de ganancias", error });
    }
};
ArticuloController.getKardex = async (req, res) => {
    try {
        const { id } = req.params;
        const data = await data_source_1.AppDataSource.query("EXEC sp_Kardex_Articulo @0", [id]);
        res.json(data);
    }
    catch (error) {
        const message = error instanceof Error ? error.message : "Error desconocido";
        res.status(500).json({ error: message });
    }
};
ArticuloController.updateStockEntry = async (req, res) => {
    try {
        const { Id, CostoCompra, PrecioVenta, EsExento, FechaVencimiento } = req.body;
        const repo = data_source_1.AppDataSource.getRepository(Articulo_1.Articulo);
        // Buscamos solo el artículo necesario
        let articulo = await repo.findOneBy({ Id });
        if (!articulo) {
            return res.status(404).json({ message: "Artículo no encontrado" });
        }
        // Actualizamos SOLO lo relacionado a la compra
        articulo.CostoCompra = Number(CostoCompra);
        articulo.PrecioVenta = Number(PrecioVenta);
        articulo.EsExento = Boolean(EsExento);
        articulo.FechaVencimiento = FechaVencimiento ? new Date(FechaVencimiento) : null;
        await repo.save(articulo);
        res.json(articulo);
    }
    catch (error) {
        res.status(400).json({ message: "Error al actualizar entrada", error });
    }
};
