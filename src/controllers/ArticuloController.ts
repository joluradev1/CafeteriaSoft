import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { Articulo } from "../entities/Articulo";
import { Like } from "typeorm";
import { logAuditoria } from "../audit/auditLogger";

export class ArticuloController {
    private static articuloRepository = AppDataSource.getRepository(Articulo);

    static getAll = async (req: Request, res: Response) => {
        try {
            const { q, contexto } = req.query;
            const query = q ? String(q).trim() : "";
            const ctx = contexto ? String(contexto).toLowerCase() : "";

            let filtroActivo = "";
            if (ctx === "compra") {
                filtroActivo = "AND ISNULL(a.Activo, 1) = 1";
            } else if (ctx === "venta") {
                filtroActivo = "AND (ISNULL(a.Activo, 1) = 1 OR ISNULL(s.Existencia, 0) > 0)";
            }

            const articulos = await AppDataSource.query(`
                SELECT TOP 2000
                    a.Id, 
                    a.Codigo, 
                    a.Nombre, 
                    a.Descripcion,
                    a.CategoriaId,
                    c.Nombre AS CategoriaNombre,
                    CAST(ISNULL(c.PorcentajeUtilidad, 30.00) AS FLOAT) AS CategoriaUtilidad,
                    a.UbicacionId,
                    u.Nombre AS UbicacionNombre,
                    ISNULL(a.Activo, 1) AS Activo,
                    a.FechaInhabilitacion,
                    a.MotivoInhabilitacion,
                    ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                    ISNULL(a.RendimientoLote, 1) AS RendimientoLote,
                    ISNULL(a.StockMinimo, 0) AS StockMinimo,
                    a.PrecioVenta,
                    a.CostoCompra,
                    a.PrecioVentaUSD,
                    a.PrecioVentaCOP,
                    a.PrecioVentaVES,
                    a.CostoCompraUSD,
                    a.CostoCompraCOP,
                    a.CostoCompraVES,
                    a.EsExento,
                    a.UtilidadEsperada,
                    ISNULL(s.Existencia, 0) AS Existencia,
                    (SELECT COUNT(1) FROM ArticuloRecetas ar WHERE ar.ArticuloPadreId = a.Id) AS TotalIngredientesReceta
                FROM Articulos a
                LEFT JOIN Categorias c ON a.CategoriaId = c.Id
                LEFT JOIN Ubicaciones u ON a.UbicacionId = u.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                WHERE (a.Nombre LIKE @0 OR a.Codigo LIKE @0)
                ${filtroActivo}
                ORDER BY a.Nombre ASC
            `, [`%${query}%`]);
    
            res.json(articulos);
        } catch (error: any) {
            console.error("❌ ERROR EN GETALL:", error.message);
            res.status(500).json({ error: error.message });
        }
    };

    static getById = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            if (!id) return res.status(400).json({ message: "ID inválido" });
            const articulos = await AppDataSource.query(`
                SELECT TOP 1
                    a.Id, 
                    a.Codigo, 
                    a.Nombre, 
                    a.Descripcion,
                    a.CategoriaId,
                    c.Nombre AS CategoriaNombre,
                    CAST(ISNULL(c.PorcentajeUtilidad, 30.00) AS FLOAT) AS CategoriaUtilidad,
                    a.UbicacionId,
                    u.Nombre AS UbicacionNombre,
                    ISNULL(a.Activo, 1) AS Activo,
                    a.FechaInhabilitacion,
                    a.MotivoInhabilitacion,
                    ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                    ISNULL(a.RendimientoLote, 1) AS RendimientoLote,
                    ISNULL(a.StockMinimo, 0) AS StockMinimo,
                    a.PrecioVenta,
                    a.CostoCompra,
                    a.PrecioVentaUSD,
                    a.PrecioVentaCOP,
                    a.PrecioVentaVES,
                    a.CostoCompraUSD,
                    a.CostoCompraCOP,
                    a.CostoCompraVES,
                    a.EsExento,
                    a.UtilidadEsperada,
                    ISNULL(s.Existencia, 0) AS Existencia
                FROM Articulos a
                LEFT JOIN Categorias c ON a.CategoriaId = c.Id
                LEFT JOIN Ubicaciones u ON a.UbicacionId = u.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                WHERE a.Id = @0
            `, [id]);

            if (!articulos || articulos.length === 0) {
                return res.status(404).json({ message: "Artículo no encontrado" });
            }
            return res.json(articulos[0]);
        } catch (error: any) {
            console.error("❌ ERROR EN GETBYID:", error.message);
            return res.status(500).json({ error: error.message });
        }
    };

    // --- MÉTODO MEJORADO: CREAR O EDITAR CON CORRELATIVO Y MULTI-MONEDA ---
    static save = async (req: Request, res: Response) => {
        try {
            const repo = AppDataSource.getRepository(Articulo);
            const { 
                Id, Nombre, Descripcion, CostoCompra, PrecioVenta, EsExento, FechaVencimiento, UtilidadEsperada,
                CategoriaId, UbicacionId,
                CostoCompraUSD, CostoCompraCOP, CostoCompraVES,
                PrecioVentaUSD, PrecioVentaCOP, PrecioVentaVES,
                TipoArticulo, UnidadMedida, RendimientoLote, StockMinimo
            } = req.body;
            if (req.params.id !== undefined && (isNaN(Number(req.params.id)) || Number(req.params.id) <= 0)) {
                return res.status(400).json({ mensaje: "El ID de artículo en la URL no es válido." });
            }
            const idFinal = req.params.id ? Number(req.params.id) : (req.body.Id ? Number(req.body.Id) : null);
            let { Codigo } = req.body;
            const esCodigoTemporal = Codigo && (Codigo.startsWith('ART-') && Codigo.length > 10);
            
            if (!idFinal && (!Codigo || Codigo.trim() === "" || esCodigoTemporal)) {

                const ultimoArt = await repo.createQueryBuilder("a")
                    .where("a.Codigo LIKE :prefijo", { prefijo: 'ART-%' })
                    .andWhere("LEN(a.Codigo) <= 10")
                    .orderBy("a.Id", "DESC")
                    .getOne();

                let nuevoNumero = 1;
                if (ultimoArt && ultimoArt.Codigo.includes('-')) {
                    const partes = ultimoArt.Codigo.split('-');
                    const ultimoNumero = parseInt(partes[1]);
                    nuevoNumero = isNaN(ultimoNumero) ? 1 : ultimoNumero + 1;
                }
            
                Codigo = `ART-${nuevoNumero.toString().padStart(3, '0')}`;
            }

            let articulo = (idFinal && idFinal > 0) ? await repo.findOneBy({ Id: idFinal }) : new Articulo();
            
            if (!articulo) {
                return res.status(404).json({ message: "Artículo no encontrado para editar" });
            }

            // Obtener tasas del sistema para auto-calcular campos si corresponden
            const configRows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema`);
            const configMap: Record<string, string> = {};
            for (const c of configRows || []) configMap[c.Clave] = c.Valor;
            const tasaCOP = parseFloat(configMap['TASA_COP'] || '4000');
            const tasaVES = parseFloat(configMap['TASA_VES'] || '820');

            if (idFinal && idFinal > 0) {
                // ==========================================
                // MODO EDICIÓN:
                // SOLO actualizar los campos que el usuario desea modificar (Nombre, Código, Impuesto).
                // NUNCA reiniciar costos ni precios existentes a cero.
                // ==========================================
                if (Codigo !== undefined && String(Codigo).trim() !== "") {
                    articulo.Codigo = String(Codigo).toUpperCase().trim();
                }
                if (Nombre !== undefined && String(Nombre).trim() !== "") {
                    articulo.Nombre = String(Nombre).toUpperCase().trim();
                }
                if (Descripcion !== undefined) {
                    articulo.Descripcion = Descripcion || "";
                }
                if (EsExento !== undefined) {
                    articulo.EsExento = Boolean(EsExento);
                }
                if (CategoriaId !== undefined && Number(CategoriaId) > 0) {
                    articulo.CategoriaId = Number(CategoriaId);
                }

                // Si y solo si se envía explícitamente un costo válido a editar:
                if (CostoCompraUSD !== undefined || (CostoCompra !== undefined && Number(CostoCompra) > 0)) {
                    const costoBase = CostoCompraUSD !== undefined ? Number(CostoCompraUSD) : Number(CostoCompra);
                    articulo.CostoCompra = costoBase;
                    articulo.CostoCompraUSD = costoBase;
                    articulo.CostoCompraCOP = CostoCompraCOP !== undefined ? Number(CostoCompraCOP) : costoBase * tasaCOP;
                    articulo.CostoCompraVES = CostoCompraVES !== undefined ? Number(CostoCompraVES) : costoBase * tasaVES;
                }

                // Si y solo si se envía explícitamente un precio de venta válido a editar:
                if (PrecioVentaUSD !== undefined || (PrecioVenta !== undefined && Number(PrecioVenta) > 0)) {
                    const precioBase = PrecioVentaUSD !== undefined ? Number(PrecioVentaUSD) : Number(PrecioVenta);
                    articulo.PrecioVenta = precioBase;
                    articulo.PrecioVentaUSD = precioBase;
                    articulo.PrecioVentaCOP = PrecioVentaCOP !== undefined ? Number(PrecioVentaCOP) : precioBase * tasaCOP;
                    articulo.PrecioVentaVES = PrecioVentaVES !== undefined ? Number(PrecioVentaVES) : precioBase * tasaVES;
                }

                if (UtilidadEsperada !== undefined) {
                    articulo.UtilidadEsperada = Number(UtilidadEsperada);
                }
                if (FechaVencimiento !== undefined) {
                    articulo.FechaVencimiento = FechaVencimiento ? new Date(FechaVencimiento) : null;
                }
                if (TipoArticulo !== undefined) {
                    articulo.TipoArticulo = String(TipoArticulo).toUpperCase().trim() || "REVENTA";
                }
                if (UnidadMedida !== undefined) {
                    articulo.UnidadMedida = String(UnidadMedida).trim() || "und";
                }
                if (RendimientoLote !== undefined && Number(RendimientoLote) > 0) {
                    articulo.RendimientoLote = Number(RendimientoLote);
                }
                if (StockMinimo !== undefined) {
                    articulo.StockMinimo = Math.max(0, Number(StockMinimo) || 0);
                }
                if (UbicacionId !== undefined) {
                    articulo.UbicacionId = UbicacionId ? Number(UbicacionId) : null;
                }
            } else {
                // ==========================================
                // MODO CREACIÓN (Nuevo Artículo):
                // ==========================================
                const costoBase = CostoCompraUSD !== undefined && CostoCompraUSD !== null ? Number(CostoCompraUSD) : Number(CostoCompra || 0);
                const precioBase = PrecioVentaUSD !== undefined && PrecioVentaUSD !== null ? Number(PrecioVentaUSD) : Number(PrecioVenta || 0);

                articulo.Codigo = (Codigo || "").toUpperCase().trim();
                articulo.Nombre = (Nombre || "").toUpperCase().trim();
                articulo.Descripcion = Descripcion || "";
                articulo.CategoriaId = CategoriaId ? Number(CategoriaId) : 1;
                articulo.CostoCompra = costoBase;
                articulo.PrecioVenta = precioBase;
                articulo.CostoCompraUSD = costoBase;
                articulo.CostoCompraCOP = CostoCompraCOP !== undefined && CostoCompraCOP !== null ? Number(CostoCompraCOP) : costoBase * tasaCOP;
                articulo.CostoCompraVES = CostoCompraVES !== undefined && CostoCompraVES !== null ? Number(CostoCompraVES) : costoBase * tasaVES;
                articulo.PrecioVentaUSD = precioBase;
                articulo.PrecioVentaCOP = PrecioVentaCOP !== undefined && PrecioVentaCOP !== null ? Number(PrecioVentaCOP) : precioBase * tasaCOP;
                articulo.PrecioVentaVES = PrecioVentaVES !== undefined && PrecioVentaVES !== null ? Number(PrecioVentaVES) : precioBase * tasaVES;
                articulo.EsExento = Boolean(EsExento);
                articulo.UtilidadEsperada = UtilidadEsperada !== undefined ? Number(UtilidadEsperada) : 30;
                articulo.FechaVencimiento = FechaVencimiento ? new Date(FechaVencimiento) : null;
                articulo.TipoArticulo = TipoArticulo ? String(TipoArticulo).toUpperCase().trim() : "REVENTA";
                articulo.UnidadMedida = UnidadMedida ? String(UnidadMedida).trim() : "und";
                articulo.RendimientoLote = RendimientoLote && Number(RendimientoLote) > 0 ? Number(RendimientoLote) : 1;
                articulo.StockMinimo = StockMinimo !== undefined ? Math.max(0, Number(StockMinimo) || 0) : 0;
                articulo.UbicacionId = UbicacionId ? Number(UbicacionId) : null;
                articulo.Activo = true;
            }

            const guardado = await repo.save(articulo);
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: Id ? "EDITAR_ARTICULO" : "CREAR_ARTICULO",
                entidad: "Articulos",
                entidadId: guardado.Id,
                estado: "OK",
                httpStatus: Id ? 200 : 201,
                payload: {
                    codigo: guardado.Codigo,
                    nombre: guardado.Nombre,
                    tipoArticulo: guardado.TipoArticulo,
                    unidadMedida: guardado.UnidadMedida,
                },
            });
            res.status(Id ? 200 : 210).json(guardado);
            
        } catch (error: any) {
            console.error("ERROR AL GUARDAR:", error);
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: req.body?.Id ? "EDITAR_ARTICULO" : "CREAR_ARTICULO",
                entidad: "Articulos",
                estado: "ERROR",
                httpStatus: 400,
                errorMensaje: error?.message || "Error al procesar artículo",
                payload: { codigo: req.body?.Codigo, nombre: req.body?.Nombre },
            });
            if (error.number === 2627) {
                return res.status(400).json({ message: "El código de barras ya existe en otro artículo" });
            }
            res.status(400).json({ message: "Error al procesar el artículo" });
        }
    };

    static getInventario = async (req: Request, res: Response) => {
        let { almacenId } = req.query;
        const param = (almacenId === "" || almacenId === undefined) ? null : almacenId;
        try {
            const inventario = await AppDataSource.query(
                "EXEC sp_Reporte_Inventario_Alertas @0", 
                [param]
            );
            const extrasRows = await AppDataSource.query(`
                SELECT a.Id,
                       ISNULL(a.Activo, 1) AS Activo,
                       a.FechaInhabilitacion,
                       a.MotivoInhabilitacion,
                       a.UbicacionId,
                       u.Nombre AS UbicacionNombre,
                       ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                       ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                       ISNULL(a.RendimientoLote, 1) AS RendimientoLote,
                       ISNULL(a.StockMinimo, 0) AS StockMinimo,
                       (SELECT COUNT(1) FROM ArticuloRecetas ar WHERE ar.ArticuloPadreId = a.Id) AS TotalIngredientesReceta
                FROM Articulos a
                LEFT JOIN Ubicaciones u ON u.Id = a.UbicacionId
            `);
            const mapExtras = new Map<number, any>();
            for (const ex of extrasRows || []) {
                mapExtras.set(Number(ex.Id), ex);
            }
            const enriquecido = (inventario || []).map((item: any) => {
                const id = Number(item.ArticuloId || item.Id);
                const ex = mapExtras.get(id);
                return ex ? { ...item, ...ex } : item;
            });
            res.json(enriquecido);
        } catch (error) {
            res.status(500).json({ mensaje: "Error al obtener reporte", error });
        }
    };

    static getGanancias = async (req: Request, res: Response) => {
        try {
            // Ganancias reales de ventas efectivas (excluye ventas anuladas Estado = 0)
            const ganancias = await AppDataSource.query(`
                SELECT 
                    A.Id AS ArticuloId,
                    A.Nombre AS Producto,
                    ISNULL(A.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    ISNULL(A.UnidadMedida, 'und') AS UnidadMedida,
                    SUM(VD.Cantidad) AS UnidadesVendidas,
                    SUM(CAST(VD.Cantidad AS DECIMAL(18,4)) * CAST(VD.PrecioUnitario AS DECIMAL(18,4))) AS IngresoTotal,
                    SUM(CAST(VD.Cantidad AS DECIMAL(18,4)) * CAST(VD.CostoHistorico AS DECIMAL(18,4))) AS CostoTotal,
                    SUM(CAST(VD.Cantidad AS DECIMAL(18,4)) * (CAST(VD.PrecioUnitario AS DECIMAL(18,4)) - CAST(VD.CostoHistorico AS DECIMAL(18,4)))) AS UtilidadReal
                FROM VentasDetalle VD
                INNER JOIN Ventas V ON VD.VentaId = V.Id
                INNER JOIN Articulos A ON VD.ArticuloId = A.Id
                WHERE V.Estado = 1
                GROUP BY A.Id, A.Nombre, A.TipoArticulo, A.UnidadMedida
                ORDER BY UtilidadReal DESC
            `);

            // Resumen de valoración del inventario actual (Costo, Precio de Venta, Utilidad Potencial)
            const invQuery = await AppDataSource.query(`
                SELECT 
                    COUNT(a.Id) as totalArticulosConStock,
                    COALESCE(SUM(s.Existencia), 0) as totalUnidadesEnStock,
                    COALESCE(SUM(CAST(s.Existencia AS DECIMAL(18,4)) * CAST(COALESCE(a.CostoCompraUSD, a.CostoCompra, 0) AS DECIMAL(18,4))), 0) as costoTotalUSD,
                    COALESCE(SUM(CAST(s.Existencia AS DECIMAL(18,4)) * CAST(COALESCE(a.PrecioVentaUSD, a.PrecioVenta, 0) AS DECIMAL(18,4))), 0) as ventaTotalUSD
                FROM Articulos a
                INNER JOIN (
                    SELECT ArticuloId, SUM(Existencia) as Existencia
                    FROM Stock
                    GROUP BY ArticuloId
                    HAVING SUM(Existencia) > 0
                ) s ON s.ArticuloId = a.Id
            `);

            // Resumen de pérdidas por Mermas registradas en MermasInventario
            let totalMermasUSD = 0;
            let totalRegistrosMerma = 0;
            try {
                const mermasQuery = await AppDataSource.query(`
                    SELECT COUNT(1) AS totalRegistros, COALESCE(SUM(CostoTotalUSD), 0) AS totalMermasUSD
                    FROM MermasInventario
                `);
                totalMermasUSD = parseFloat(mermasQuery[0]?.totalMermasUSD) || 0;
                totalRegistrosMerma = parseInt(mermasQuery[0]?.totalRegistros) || 0;
            } catch {}

            const costoTotalUSD = parseFloat(invQuery[0]?.costoTotalUSD) || 0;
            const ventaTotalUSD = parseFloat(invQuery[0]?.ventaTotalUSD) || 0;
            const utilidadPotencialUSD = ventaTotalUSD - costoTotalUSD;
            const margenPotencialPorcentaje = ventaTotalUSD > 0 ? ((utilidadPotencialUSD / ventaTotalUSD) * 100) : 0;
            const totalArticulosConStock = parseInt(invQuery[0]?.totalArticulosConStock) || 0;
            const totalUnidadesEnStock = parseFloat(invQuery[0]?.totalUnidadesEnStock) || 0;

            let totalIngresoUSD = 0;
            let totalCostoUSD = 0;
            let totalGananciaUSD = 0;
            for (const g of ganancias) {
                totalIngresoUSD += parseFloat(g.IngresoTotal) || 0;
                totalCostoUSD += parseFloat(g.CostoTotal) || 0;
                totalGananciaUSD += parseFloat(g.UtilidadReal) || 0;
            }
            const margenRealPorcentaje = totalIngresoUSD > 0 ? ((totalGananciaUSD / totalIngresoUSD) * 100) : 0;
            const utilidadNetaDespuesMermasUSD = totalGananciaUSD - totalMermasUSD;

            res.json({
                ganancias,
                resumenInventario: {
                    costoTotalUSD,
                    ventaTotalUSD,
                    utilidadPotencialUSD,
                    margenPotencialPorcentaje,
                    totalArticulosConStock,
                    totalUnidadesEnStock
                },
                resumenVentas: {
                    totalIngresoUSD,
                    totalCostoUSD,
                    totalGananciaUSD,
                    margenRealPorcentaje,
                    totalMermasUSD,
                    totalRegistrosMerma,
                    utilidadNetaDespuesMermasUSD
                }
            });
        } catch (error) {
            console.error("Error al obtener rentabilidad:", error);
            res.status(500).json({ mensaje: "Error al obtener reporte de ganancias", error });
        }
    };

    static getKardex = async (req: Request, res: Response) => {
        try {
            const { id } = req.params;
            const articuloId = Number(id);

            if (!articuloId || isNaN(articuloId)) {
                return res.status(400).json({ error: "ID de artículo inválido." });
            }

            // 1. Compras (Entradas)
            const compras = await AppDataSource.query(`
                SELECT 
                    c.FechaDocumento AS Fecha,
                    'COMPRA' AS Tipo,
                    cd.Cantidad AS Cantidad,
                    cd.CostoUnitario AS Precio,
                    ISNULL(c.NumeroFactura, 'S/N') AS Referencia,
                    ISNULL(p.RazonSocial, 'PROVEEDOR GENERAL') AS Detalle,
                    COALESCE(aud.Usuario, u.Usuario, 'SISTEMA') AS Usuario
                FROM ComprasDetalle cd
                INNER JOIN Compras c ON cd.CompraId = c.Id
                LEFT JOIN Proveedores p ON c.ProveedorId = p.Id
                OUTER APPLY (
                    SELECT TOP 1 a.Usuario, a.UsuarioId
                    FROM AuditoriaAcciones a
                    WHERE a.Entidad = 'Compras' AND (a.EntidadId = CAST(c.Id AS VARCHAR) OR a.PayloadJson LIKE '%"compraId":' + CAST(c.Id AS VARCHAR) + '%') AND a.Estado = 'OK'
                ) aud
                LEFT JOIN Usuarios u ON aud.UsuarioId = u.Id
                WHERE cd.ArticuloId = @0
            `, [articuloId]);

            // 2. Ventas (Salidas)
            const ventas = await AppDataSource.query(`
                SELECT 
                    v.Fecha AS Fecha,
                    'VENTA' AS Tipo,
                    -vd.Cantidad AS Cantidad,
                    vd.PrecioUnitario AS Precio,
                    ISNULL(v.NumeroFactura, 'S/N') AS Referencia,
                    ISNULL(cl.Nombre, 'CLIENTE GENERAL') AS Detalle,
                    COALESCE(aud.Usuario, u.Usuario, uCaja.Usuario, 'SISTEMA') AS Usuario
                FROM VentasDetalle vd
                INNER JOIN Ventas v ON vd.VentaId = v.Id
                LEFT JOIN Clientes cl ON v.ClienteId = cl.Id
                LEFT JOIN SesionesCaja cs ON v.SesionCajaId = cs.Id
                LEFT JOIN Usuarios uCaja ON cs.UsuarioId = uCaja.Id
                OUTER APPLY (
                    SELECT TOP 1 a.Usuario, a.UsuarioId
                    FROM AuditoriaAcciones a
                    WHERE a.Entidad = 'Ventas' AND a.EntidadId = CAST(v.Id AS VARCHAR) AND a.Estado = 'OK'
                ) aud
                LEFT JOIN Usuarios u ON aud.UsuarioId = u.Id
                WHERE vd.ArticuloId = @0
            `, [articuloId]);

            // 3. Ajustes de Inventario (Entradas Positivas o Salidas Negativas)
            const ajustes = await AppDataSource.query(`
                SELECT 
                    a.Fecha AS Fecha,
                    CASE WHEN ISNULL(JSON_VALUE(a.PayloadJson, '$.tipo'), 'POSITIVO') = 'NEGATIVO' THEN 'AJUSTE NEGATIVO' ELSE 'AJUSTE POSITIVO' END AS Tipo,
                    CASE WHEN ISNULL(JSON_VALUE(a.PayloadJson, '$.tipo'), 'POSITIVO') = 'NEGATIVO' 
                         THEN -CAST(ISNULL(JSON_VALUE(a.PayloadJson, '$.cantidad'), 0) AS DECIMAL(18,2))
                         ELSE CAST(ISNULL(JSON_VALUE(a.PayloadJson, '$.cantidad'), 0) AS DECIMAL(18,2)) 
                    END AS Cantidad,
                    ISNULL(art.PrecioVentaUSD, ISNULL(art.PrecioVenta, 0)) AS Precio,
                    'AJUSTE' AS Referencia,
                    ISNULL(JSON_VALUE(a.PayloadJson, '$.motivo'), 'Ajuste manual de inventario') AS Detalle,
                    COALESCE(a.Usuario, u.Usuario, 'ADMIN') AS Usuario
                FROM AuditoriaAcciones a
                LEFT JOIN Usuarios u ON a.UsuarioId = u.Id
                LEFT JOIN Articulos art ON art.Id = CAST(a.EntidadId AS INT)
                WHERE a.Entidad = 'Stock' AND a.EntidadId = CAST(@0 AS VARCHAR) AND a.Accion = 'AJUSTE_INVENTARIO' AND a.Estado = 'OK'
            `, [articuloId]);

            // 4. Cambios de Precios y Actualizaciones
            const otros = await AppDataSource.query(`
                SELECT 
                    a.Fecha AS Fecha,
                    a.Accion AS Tipo,
                    0 AS Cantidad,
                    CAST(ISNULL(JSON_VALUE(a.PayloadJson, '$.precioNuevoUSD'), 0) AS DECIMAL(18,2)) AS Precio,
                    'AUDITORIA' AS Referencia,
                    CONCAT('Modificación de precio / datos por ', COALESCE(a.Usuario, u.Usuario, 'ADMIN')) AS Detalle,
                    COALESCE(a.Usuario, u.Usuario, 'ADMIN') AS Usuario
                FROM AuditoriaAcciones a
                LEFT JOIN Usuarios u ON a.UsuarioId = u.Id
                WHERE a.Entidad = 'Articulos' AND a.EntidadId = CAST(@0 AS VARCHAR) 
                  AND a.Accion IN ('CORRECCION_PRECIO_VENTA', 'ACTUALIZAR_ENTRADA_STOCK') AND a.Estado = 'OK'
            `, [articuloId]);

            // Unificar todos los movimientos y ordenar por fecha descendente
            const movimientos = [...compras, ...ventas, ...ajustes, ...otros].map(m => ({
                ...m,
                UsuarioMovimiento: m.Usuario || 'SISTEMA'
            })).sort((a, b) => new Date(b.Fecha).getTime() - new Date(a.Fecha).getTime());

            return res.json(movimientos);
        } catch (error: any) {
            console.error("Error al obtener kardex completo:", error.message);
            return res.status(500).json({ error: error.message });
        }
    };


    static updateStockEntry = async (req: Request, res: Response) => {
        try {
            const { 
                Id, Nombre, CostoCompra, PrecioVenta, EsExento, FechaVencimiento, UtilidadEsperada,
                CostoCompraUSD, CostoCompraCOP, CostoCompraVES,
                PrecioVentaUSD, PrecioVentaCOP, PrecioVentaVES,
                CategoriaId, TipoArticulo, UnidadMedida, RendimientoLote, StockMinimo
            } = req.body;
            const repo = AppDataSource.getRepository(Articulo);
    
            // Buscamos solo el artículo necesario
            let articulo = await repo.findOneBy({ Id });
    
            if (!articulo) {
                return res.status(404).json({ message: "Artículo no encontrado" });
            }

            if (Nombre && String(Nombre).trim() !== "") {
                articulo.Nombre = String(Nombre).trim().toUpperCase();
            }

            const configRows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema WHERE Clave IN ('TASA_COP', 'TASA_VES')`);
            const configMap: Record<string, string> = {};
            for (const c of configRows || []) configMap[c.Clave] = c.Valor;
            const tasaCOP = parseFloat(configMap['TASA_COP'] || '4000');
            const tasaVES = parseFloat(configMap['TASA_VES'] || '820');

            let costoBase = CostoCompraUSD !== undefined && CostoCompraUSD !== null 
                ? Number(CostoCompraUSD) 
                : Number(CostoCompra || 0);
            let precioBase = PrecioVentaUSD !== undefined && PrecioVentaUSD !== null 
                ? Number(PrecioVentaUSD) 
                : Number(PrecioVenta || 0);

            let costoCOPFinal = CostoCompraCOP !== undefined && CostoCompraCOP !== null ? Number(CostoCompraCOP) : Number((costoBase * tasaCOP).toFixed(2));
            let costoVESFinal = CostoCompraVES !== undefined && CostoCompraVES !== null ? Number(CostoCompraVES) : Number((costoBase * tasaVES).toFixed(2));

            // Protección contra inversión de tasas (cuando CostoCompraCOP y CostoCompraVES llegan iguales por usar tasa BCV en compra COP)
            if (costoCOPFinal > 0 && Math.abs(costoCOPFinal - costoVESFinal) < 0.05 && tasaCOP >= 1000 && Math.abs(tasaCOP - tasaVES) > 100) {
                costoBase = Number((costoCOPFinal / tasaCOP).toFixed(4));
                costoVESFinal = Number((costoBase * tasaVES).toFixed(2));
            }

            let precioCOPFinal = PrecioVentaCOP !== undefined && PrecioVentaCOP !== null ? Math.round(Number(PrecioVentaCOP)) : Math.round(precioBase * tasaCOP);
            let precioVESFinal = PrecioVentaVES !== undefined && PrecioVentaVES !== null ? Number(PrecioVentaVES) : Number((precioBase * tasaVES).toFixed(2));

            if (precioCOPFinal > 0 && Math.abs(precioCOPFinal - precioVESFinal) < 0.05 && tasaCOP >= 1000 && Math.abs(tasaCOP - tasaVES) > 100) {
                precioBase = Number((precioCOPFinal / tasaCOP).toFixed(4));
                precioVESFinal = Number((precioBase * tasaVES).toFixed(2));
            }

            // Actualizamos costos y precios en base USD (4 decimales) y monedas locales sincronizadas
            articulo.CostoCompra = Number(costoBase.toFixed(4));
            articulo.CostoCompraUSD = Number(costoBase.toFixed(4));
            articulo.CostoCompraCOP = Number(costoCOPFinal.toFixed(2));
            articulo.CostoCompraVES = Number(costoVESFinal.toFixed(2));

            articulo.PrecioVenta = Number(precioBase.toFixed(4));
            articulo.PrecioVentaUSD = Number(precioBase.toFixed(4));
            articulo.PrecioVentaCOP = Math.round(precioCOPFinal);
            articulo.PrecioVentaVES = Number(precioVESFinal.toFixed(2));

            articulo.EsExento = Boolean(EsExento);    
            articulo.UtilidadEsperada = UtilidadEsperada !== undefined ? Number(UtilidadEsperada) : 30;
            articulo.FechaVencimiento = FechaVencimiento ? new Date(FechaVencimiento) : null;
            if (CategoriaId !== undefined && CategoriaId !== null) {
                articulo.CategoriaId = Number(CategoriaId);
            }
            if (req.body.UbicacionId !== undefined) {
                articulo.UbicacionId = req.body.UbicacionId ? Number(req.body.UbicacionId) : null;
            }
            if (TipoArticulo !== undefined && TipoArticulo !== null) {
                articulo.TipoArticulo = String(TipoArticulo).toUpperCase().trim() || "REVENTA";
            }
            if (UnidadMedida !== undefined && UnidadMedida !== null) {
                articulo.UnidadMedida = String(UnidadMedida).trim() || "und";
            }
            if (RendimientoLote !== undefined && Number(RendimientoLote) > 0) {
                articulo.RendimientoLote = Number(RendimientoLote);
            }
            if (StockMinimo !== undefined && StockMinimo !== null) {
                articulo.StockMinimo = Math.max(0, Number(StockMinimo) || 0);
            }

            await repo.save(articulo);
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ACTUALIZAR_ENTRADA_STOCK",
                entidad: "Articulos",
                entidadId: Id,
                estado: "OK",
                httpStatus: 200,
                payload: {
                    costoCompraUSD: costoBase,
                    costoCompraVES: articulo.CostoCompraVES,
                    costoCompraCOP: articulo.CostoCompraCOP,
                    precioVentaUSD: precioBase,
                    precioVentaVES: articulo.PrecioVentaVES,
                    precioVentaCOP: articulo.PrecioVentaCOP,
                },
            });
            res.json(articulo);
        } catch (error) {
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "ACTUALIZAR_ENTRADA_STOCK",
                entidad: "Articulos",
                entidadId: req.body?.Id,
                estado: "ERROR",
                httpStatus: 400,
                errorMensaje: error instanceof Error ? error.message : "Error al actualizar entrada",
            });
            res.status(400).json({ message: "Error al actualizar entrada", error });
        }
    };

    static async getSearch(req: Request, res: Response) {
        try {
            const { q } = req.query;
            const query = q ? String(q).trim() : "";
    
            const articulos = await AppDataSource.query(`
                SELECT TOP 40
                    a.Id, 
                    a.Codigo, 
                    a.Nombre, 
                    a.PrecioVenta,
                    a.CostoCompra,
                    a.PrecioVentaUSD,
                    a.PrecioVentaCOP,
                    a.PrecioVentaVES,
                    a.CostoCompraUSD,
                    a.CostoCompraCOP,
                    a.CostoCompraVES,
                    a.UtilidadEsperada,
                    a.CategoriaId,
                    c.Nombre AS CategoriaNombre,
                    c.PorcentajeUtilidad AS CategoriaUtilidad,
                    ISNULL(a.TipoArticulo, 'REVENTA') AS TipoArticulo,
                    ISNULL(a.UnidadMedida, 'und') AS UnidadMedida,
                    ISNULL(a.RendimientoLote, 1) AS RendimientoLote,
                    ISNULL(a.StockMinimo, 0) AS StockMinimo,
                    ISNULL(s.Existencia, 0) AS Existencia,
                    (SELECT COUNT(1) FROM ArticuloRecetas ar WHERE ar.ArticuloPadreId = a.Id) AS TotalIngredientesReceta
                FROM Articulos a
                LEFT JOIN Categorias c ON a.CategoriaId = c.Id
                LEFT JOIN (
                    SELECT ArticuloId, SUM(Existencia) AS Existencia FROM Stock GROUP BY ArticuloId
                ) s ON a.Id = s.ArticuloId
                WHERE a.Nombre LIKE @0 OR a.Codigo LIKE @0
            `, [`%${query}%`]);
    
            res.json(articulos);
        } catch (error: any) {
            console.error("❌ ERROR EN BUSQUEDA:", error.message);
            res.status(500).json({ error: error.message });
        }
    }

    static realizarAjusteInventario = async (req: Request, res: Response) => {
        try {
            const { articuloId, tipo, cantidad, motivo, almacenId = 4 } = req.body;
            const cantNum = Number(cantidad);

            if (!articuloId || !tipo || !cantNum || cantNum <= 0 || !motivo) {
                return res.status(400).json({ mensaje: "Artículo, tipo (POSITIVO/NEGATIVO), cantidad válida y motivo son obligatorios." });
            }

            if (!['POSITIVO', 'NEGATIVO'].includes(String(tipo).toUpperCase())) {
                return res.status(400).json({ mensaje: "El tipo de ajuste debe ser POSITIVO o NEGATIVO." });
            }

            const artRows = await AppDataSource.query(`SELECT Id, Nombre, Codigo FROM Articulos WHERE Id = @0`, [articuloId]);
            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: "El artículo especificado no existe." });
            }

            const stockRows = await AppDataSource.query(
                `SELECT Existencia FROM Stock WHERE ArticuloId = @0 AND AlmacenId = @1`,
                [articuloId, almacenId]
            );

            const stockActual = stockRows && stockRows.length > 0 ? Number(stockRows[0].Existencia || 0) : 0;
            const tipoUpper = String(tipo).toUpperCase();

            if (tipoUpper === 'NEGATIVO' && cantNum > stockActual) {
                return res.status(400).json({
                    mensaje: `No se puede realizar un ajuste negativo de ${cantNum} unidades. Existencia actual en el almacén: ${stockActual}.`
                });
            }

            let nuevoStockAlmacen = stockActual;

            if (stockRows && stockRows.length > 0) {
                if (tipoUpper === 'POSITIVO') {
                    nuevoStockAlmacen = stockActual + cantNum;
                } else {
                    nuevoStockAlmacen = stockActual - cantNum;
                }
                await AppDataSource.query(
                    `UPDATE Stock SET Existencia = @0 WHERE ArticuloId = @1 AND AlmacenId = @2`,
                    [nuevoStockAlmacen, articuloId, almacenId]
                );
            } else {
                if (tipoUpper === 'POSITIVO') {
                    nuevoStockAlmacen = cantNum;
                    await AppDataSource.query(
                        `INSERT INTO Stock (ArticuloId, AlmacenId, Existencia) VALUES (@0, @1, @2)`,
                        [articuloId, almacenId, nuevoStockAlmacen]
                    );
                } else {
                    return res.status(400).json({ mensaje: "No hay stock registrado para este artículo en el almacén seleccionado." });
                }
            }

            const stockTotalRows = await AppDataSource.query(
                `SELECT ISNULL(SUM(Existencia), 0) AS TotalExistencia FROM Stock WHERE ArticuloId = @0`,
                [articuloId]
            );
            const totalExistencia = stockTotalRows && stockTotalRows.length > 0 ? Number(stockTotalRows[0].TotalExistencia) : nuevoStockAlmacen;

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "AJUSTE_INVENTARIO",
                entidad: "Stock",
                entidadId: Number(articuloId),
                estado: "OK",
                httpStatus: 200,
                payload: {
                    articuloCodigo: artRows[0].Codigo,
                    articuloNombre: artRows[0].Nombre,
                    tipo: tipoUpper,
                    cantidad: cantNum,
                    motivo: String(motivo).trim(),
                    almacenId,
                    stockAnterior: stockActual,
                    stockNuevoAlmacen: nuevoStockAlmacen,
                    totalExistencia
                },
            });

            return res.json({
                mensaje: `Ajuste de inventario (${tipoUpper}) registrado correctamente.`,
                existenciaAlmacen: nuevoStockAlmacen,
                totalExistencia
            });
        } catch (error: any) {
            console.error("Error al realizar ajuste de inventario:", error.message);
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "AJUSTE_INVENTARIO",
                entidad: "Stock",
                entidadId: req.body?.articuloId,
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al procesar ajuste de inventario",
                payload: req.body
            });
            return res.status(500).json({ mensaje: "Error interno al procesar el ajuste de inventario.", error: error.message });
        }
    };

    static corregirPrecioVenta = async (req: Request, res: Response) => {
        try {
            const { articuloId, precioVenta, moneda = 'USD', precioVentaUSD, precioVentaCOP, precioVentaVES, utilidadEsperada } = req.body;
            const id = Number(articuloId);

            if (!id || isNaN(id)) {
                return res.status(400).json({ mensaje: "El ID del artículo es obligatorio." });
            }

            const artRows = await AppDataSource.query(`
                SELECT a.Id, a.Codigo, a.Nombre, a.CategoriaId, c.Nombre AS CategoriaNombre, 
                       a.PrecioVenta, a.PrecioVentaUSD, a.PrecioVentaCOP, a.PrecioVentaVES,
                       a.CostoCompraUSD, a.CostoCompra, a.UtilidadEsperada
                FROM Articulos a
                LEFT JOIN Categorias c ON a.CategoriaId = c.Id
                WHERE a.Id = @0
            `, [id]);
            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: "Artículo no encontrado." });
            }

            const art = artRows[0];
            const configRows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema`);
            const configMap: Record<string, string> = {};
            for (const c of configRows || []) configMap[c.Clave] = c.Valor;

            const tasaCOP = parseFloat(configMap['TASA_COP'] || '4000');
            const tasaVES = parseFloat(configMap['TASA_VES'] || '820');

            let finalUSD = 0;
            let finalCOP = 0;
            let finalVES = 0;

            const valorIngresado = precioVenta !== undefined && precioVenta !== null ? Number(precioVenta) : 0;
            const monedaUpper = String(moneda).toUpperCase();

            if (monedaUpper === 'COP') {
                finalCOP = Math.round(valorIngresado > 0 ? valorIngresado : Number(precioVentaCOP || 0));
                finalUSD = tasaCOP > 0 ? Number((finalCOP / tasaCOP).toFixed(4)) : 0;
                finalVES = Number((finalUSD * tasaVES).toFixed(2));
            } else if (monedaUpper === 'VES') {
                finalVES = Number((valorIngresado > 0 ? valorIngresado : Number(precioVentaVES || 0)).toFixed(2));
                finalUSD = tasaVES > 0 ? Number((finalVES / tasaVES).toFixed(4)) : 0;
                finalCOP = Math.round(finalUSD * tasaCOP);
            } else {
                finalUSD = Number((valorIngresado > 0 ? valorIngresado : Number(precioVentaUSD || 0)).toFixed(4));
                finalCOP = Math.round(finalUSD * tasaCOP);
                finalVES = Number((finalUSD * tasaVES).toFixed(2));
            }

            if (!finalUSD || finalUSD <= 0) {
                return res.status(400).json({ mensaje: "El precio de venta debe ser un número mayor a cero." });
            }

            // Calcular o usar utilidad esperada
            const costoBase = Number(art.CostoCompraUSD || art.CostoCompra || 0);
            let utilidadFinal = utilidadEsperada !== undefined && utilidadEsperada !== null 
                ? Number(utilidadEsperada) 
                : (costoBase > 0 ? ((finalUSD - costoBase) / costoBase) * 100 : Number(art.UtilidadEsperada || 30));

            await AppDataSource.query(`
                UPDATE Articulos
                SET 
                    PrecioVenta = @1,
                    PrecioVentaUSD = @1,
                    PrecioVentaCOP = @2,
                    PrecioVentaVES = @3,
                    UtilidadEsperada = @4
                WHERE Id = @0
            `, [id, finalUSD, finalCOP, finalVES, utilidadFinal]);

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "CORRECCION_PRECIO_VENTA",
                entidad: "Articulos",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: {
                    codigo: art.Codigo,
                    nombre: art.Nombre,
                    precioAnteriorUSD: art.PrecioVentaUSD || art.PrecioVenta,
                    precioNuevoUSD: finalUSD,
                    precioNuevoCOP: finalCOP,
                    precioNuevoVES: finalVES,
                    utilidadNueva: utilidadFinal,
                    monedaIngresada: monedaUpper,
                    valorIngresado
                }
            });

            return res.json({
                mensaje: "Precio de venta corregido exitosamente.",
                articulo: {
                    Id: id,
                    PrecioVenta: finalUSD,
                    PrecioVentaUSD: finalUSD,
                    PrecioVentaCOP: finalCOP,
                    PrecioVentaVES: finalVES,
                    UtilidadEsperada: utilidadFinal
                }
            });
        } catch (error: any) {
            console.error("Error al corregir precio de venta:", error.message);
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "CORRECCION_PRECIO_VENTA",
                entidad: "Articulos",
                entidadId: req.body?.articuloId,
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al corregir precio",
                payload: req.body
            });
            return res.status(500).json({ mensaje: "Error interno al corregir el precio de venta.", error: error.message });
        }
    };

    static previsualizarAjustePreciosCategoria = async (req: Request, res: Response) => {
        try {
            const { categoriaId, nuevaUtilidad } = req.body;
            const catId = Number(categoriaId);
            const margen = Number(nuevaUtilidad);

            if (!catId) {
                return res.status(400).json({ mensaje: "El ID de la categoría es obligatorio." });
            }
            if (isNaN(margen) || margen < 0) {
                return res.status(400).json({ mensaje: "El porcentaje de utilidad debe ser un número mayor o igual a 0." });
            }

            const configRows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema`);
            const configMap: Record<string, string> = {};
            for (const c of configRows || []) configMap[c.Clave] = c.Valor;
            const tasaCOP = parseFloat(configMap['TASA_COP'] || '4000');
            const tasaVES = parseFloat(configMap['TASA_VES'] || '820');

            const articulos = await AppDataSource.query(`
                SELECT 
                    a.Id, 
                    a.Codigo, 
                    a.Nombre, 
                    a.CategoriaId, 
                    c.Nombre AS CategoriaNombre,
                    CAST(ISNULL(a.CostoCompraUSD, a.CostoCompra) AS FLOAT) AS CostoActualUSD,
                    CAST(ISNULL(a.PrecioVentaUSD, a.PrecioVenta) AS FLOAT) AS PrecioAnteriorUSD,
                    CAST(ISNULL(a.PrecioVentaCOP, 0) AS FLOAT) AS PrecioAnteriorCOP,
                    CAST(ISNULL(a.PrecioVentaVES, 0) AS FLOAT) AS PrecioAnteriorVES,
                    CAST(ISNULL(a.UtilidadEsperada, 0) AS FLOAT) AS UtilidadAnterior
                FROM Articulos a
                INNER JOIN Categorias c ON a.CategoriaId = c.Id
                WHERE a.CategoriaId = @0
                ORDER BY a.Nombre ASC
            `, [catId]);

            const factor = 1 + (margen / 100);

            const previsualizacion = articulos.map((art: any) => {
                const costo = Number(art.CostoActualUSD) || 0;
                const precioNuevoUSD = Number((costo * factor).toFixed(4));
                const precioNuevoCOP = Math.round(precioNuevoUSD * tasaCOP);
                const precioNuevoVES = Number((precioNuevoUSD * tasaVES).toFixed(2));
                const difUSD = Number((precioNuevoUSD - Number(art.PrecioAnteriorUSD)).toFixed(4));

                return {
                    ...art,
                    PrecioNuevoUSD: precioNuevoUSD,
                    PrecioNuevoCOP: precioNuevoCOP,
                    PrecioNuevoVES: precioNuevoVES,
                    DiferenciaUSD: difUSD,
                    NuevaUtilidad: margen
                };
            });

            return res.json({
                totalArticulos: previsualizacion.length,
                nuevaUtilidad: margen,
                articulos: previsualizacion
            });
        } catch (error: any) {
            console.error("Error al previsualizar ajuste de categoría:", error.message);
            return res.status(500).json({ mensaje: "Error interno al previsualizar precios.", error: error.message });
        }
    };

    static ajustarPreciosCategoria = async (req: Request, res: Response) => {
        try {
            const { categoriaId, nuevaUtilidad, actualizarUtilidadCategoria = true } = req.body;
            const catId = Number(categoriaId);
            const margen = Number(nuevaUtilidad);

            if (!catId) {
                return res.status(400).json({ mensaje: "El ID de la categoría es obligatorio." });
            }
            if (isNaN(margen) || margen < 0) {
                return res.status(400).json({ mensaje: "El porcentaje de utilidad debe ser un número mayor o igual a 0." });
            }

            const catRows = await AppDataSource.query(`SELECT Id, Nombre, PorcentajeUtilidad FROM Categorias WHERE Id = @0`, [catId]);
            if (!catRows || catRows.length === 0) {
                return res.status(404).json({ mensaje: "Categoría no encontrada." });
            }
            const categoriaInfo = catRows[0];

            const configRows = await AppDataSource.query(`SELECT Clave, Valor FROM ConfiguracionSistema`);
            const configMap: Record<string, string> = {};
            for (const c of configRows || []) configMap[c.Clave] = c.Valor;
            const tasaCOP = parseFloat(configMap['TASA_COP'] || '4000');
            const tasaVES = parseFloat(configMap['TASA_VES'] || '820');

            const articulos = await AppDataSource.query(`
                SELECT Id, Codigo, Nombre, 
                       ISNULL(CostoCompraUSD, CostoCompra) AS CostoBase,
                       ISNULL(PrecioVentaUSD, PrecioVenta) AS PrecioAnterior
                FROM Articulos 
                WHERE CategoriaId = @0
            `, [catId]);

            if (!articulos || articulos.length === 0) {
                return res.status(400).json({ mensaje: "No hay artículos en la categoría seleccionada para ajustar." });
            }

            const factorMargen = 1 + (margen / 100);

            await AppDataSource.transaction(async (manager) => {
                await manager.query(`
                    UPDATE Articulos
                    SET 
                        PrecioVenta = ROUND(ISNULL(CostoCompraUSD, CostoCompra) * @1, 4),
                        PrecioVentaUSD = ROUND(ISNULL(CostoCompraUSD, CostoCompra) * @1, 4),
                        PrecioVentaCOP = ROUND(ROUND(ISNULL(CostoCompraUSD, CostoCompra) * @1, 4) * @2, 0),
                        PrecioVentaVES = ROUND(ROUND(ISNULL(CostoCompraUSD, CostoCompra) * @1, 4) * @3, 2),
                        UtilidadEsperada = @4
                    WHERE CategoriaId = @0
                `, [catId, factorMargen, tasaCOP, tasaVES, margen]);

                if (actualizarUtilidadCategoria) {
                    await manager.query(`
                        UPDATE Categorias 
                        SET PorcentajeUtilidad = @1 
                        WHERE Id = @0
                    `, [catId, margen]);
                }
            });

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "AJUSTE_PRECIOS_POR_CATEGORIA",
                entidad: "Categorias",
                entidadId: catId,
                estado: "OK",
                httpStatus: 200,
                payload: {
                    categoriaId: catId,
                    categoriaNombre: categoriaInfo.Nombre,
                    utilidadAnterior: categoriaInfo.PorcentajeUtilidad,
                    nuevaUtilidad: margen,
                    totalArticulosActualizados: articulos.length,
                    actualizoUtilidadDefaultCategoria: actualizarUtilidadCategoria
                }
            });

            return res.json({
                mensaje: `Se actualizaron los precios de ${articulos.length} artículo(s) de la categoría "${categoriaInfo.Nombre}" con la nueva utilidad del ${margen}%.`,
                totalActualizados: articulos.length,
                categoriaId: catId,
                nuevaUtilidad: margen
            });
        } catch (error: any) {
            console.error("Error al ajustar precios por categoría:", error.message);
            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "AJUSTE_PRECIOS_POR_CATEGORIA",
                entidad: "Categorias",
                entidadId: req.body?.categoriaId,
                estado: "ERROR",
                httpStatus: 500,
                errorMensaje: error?.message || "Error al actualizar precios",
                payload: req.body
            });
            return res.status(500).json({ mensaje: "Error interno al ajustar precios por categoría.", error: error.message });
        }
    };

    static eliminarOInhabilitar = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            const motivo = String(req.body?.motivo || req.query?.motivo || "").trim();
            if (!id) return res.status(400).json({ mensaje: "ID de artículo inválido." });

            const artRows = await AppDataSource.query(
                `SELECT TOP 1 Id, Codigo, Nombre, ISNULL(Activo, 1) AS Activo FROM Articulos WHERE Id = @0`,
                [id]
            );
            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: "El artículo no existe." });
            }
            const art = artRows[0];

            const movs = await AppDataSource.query(`
                SELECT
                    (SELECT COUNT(1) FROM VentasDetalle WHERE ArticuloId = @0) AS ventas,
                    (SELECT COUNT(1) FROM ComprasDetalle WHERE ArticuloId = @0) AS compras,
                    CASE WHEN OBJECT_ID('dbo.TomasInventarioDetalle', 'U') IS NOT NULL
                        THEN (SELECT COUNT(1) FROM TomasInventarioDetalle WHERE ArticuloId = @0) ELSE 0 END AS tomas,
                    CASE WHEN OBJECT_ID('dbo.Ofertas', 'U') IS NOT NULL
                        THEN (SELECT COUNT(1) FROM Ofertas WHERE ArticuloId = @0) ELSE 0 END AS ofertas,
                    CASE WHEN OBJECT_ID('dbo.ArticuloRecetas', 'U') IS NOT NULL
                        THEN (SELECT COUNT(1) FROM ArticuloRecetas WHERE ArticuloPadreId = @0 OR InsumoId = @0) ELSE 0 END AS recetas,
                    CASE WHEN OBJECT_ID('dbo.MermasInventario', 'U') IS NOT NULL
                        THEN (SELECT COUNT(1) FROM MermasInventario WHERE ArticuloId = @0) ELSE 0 END AS mermas,
                    CASE WHEN OBJECT_ID('dbo.OrdenesProduccion', 'U') IS NOT NULL
                        THEN (SELECT COUNT(1) FROM OrdenesProduccion WHERE ArticuloId = @0) ELSE 0 END AS producciones
            `, [id]);

            const m = movs[0] || {};
            const totalMovs =
                Number(m.ventas || 0) +
                Number(m.compras || 0) +
                Number(m.tomas || 0) +
                Number(m.ofertas || 0) +
                Number(m.recetas || 0) +
                Number(m.mermas || 0) +
                Number(m.producciones || 0);

            if (totalMovs === 0) {
                await AppDataSource.query(`DELETE FROM Stock WHERE ArticuloId = @0`, [id]);
                await AppDataSource.query(`DELETE FROM Articulos WHERE Id = @0`, [id]);

                await logAuditoria({
                    req,
                    modulo: "INVENTARIO",
                    accion: "ELIMINAR_ARTICULO",
                    entidad: "Articulos",
                    entidadId: id,
                    estado: "OK",
                    httpStatus: 200,
                    payload: { codigo: art.Codigo, nombre: art.Nombre, tipoBorrado: "FISICO" },
                });

                return res.json({
                    accion: "ELIMINADO",
                    mensaje: `El artículo "${art.Nombre}" no tenía movimientos y fue eliminado definitivamente del sistema.`,
                });
            }

            const motivoFinal = motivo || "Inhabilitado por administrador (posee movimientos históricos)";
            await AppDataSource.query(
                `UPDATE Articulos
                 SET Activo = 0, FechaInhabilitacion = GETDATE(), MotivoInhabilitacion = @0
                 WHERE Id = @1`,
                [motivoFinal, id]
            );

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: "INHABILITAR_ARTICULO",
                entidad: "Articulos",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { codigo: art.Codigo, nombre: art.Nombre, motivo: motivoFinal, totalMovimientos: totalMovs },
            });

            return res.json({
                accion: "INHABILITADO",
                mensaje: `El artículo "${art.Nombre}" tiene ${totalMovs} movimiento(s) en historial, por lo que fue INHABILITADO (no podrá ingresar en compras, pero su historial y Kardex se conservan intactos).`,
            });
        } catch (error: any) {
            console.error("Error al eliminar/inhabilitar artículo:", error?.message);
            return res.status(500).json({ mensaje: "Error al procesar eliminación/inhabilitación del artículo.", error: error?.message });
        }
    };

    static cambiarEstado = async (req: Request, res: Response) => {
        try {
            const id = Number(req.params.id);
            const activo = Boolean(req.body?.activo);
            const motivo = String(req.body?.motivo || "").trim();

            if (!id) return res.status(400).json({ mensaje: "ID inválido." });

            const artRows = await AppDataSource.query(`SELECT TOP 1 Id, Codigo, Nombre FROM Articulos WHERE Id = @0`, [id]);
            if (!artRows || artRows.length === 0) {
                return res.status(404).json({ mensaje: "Artículo no encontrado." });
            }

            if (activo) {
                await AppDataSource.query(
                    `UPDATE Articulos SET Activo = 1, FechaInhabilitacion = NULL, MotivoInhabilitacion = NULL WHERE Id = @0`,
                    [id]
                );
            } else {
                await AppDataSource.query(
                    `UPDATE Articulos SET Activo = 0, FechaInhabilitacion = GETDATE(), MotivoInhabilitacion = @0 WHERE Id = @1`,
                    [motivo || "Inhabilitado manualmente", id]
                );
            }

            await logAuditoria({
                req,
                modulo: "INVENTARIO",
                accion: activo ? "REACTIVAR_ARTICULO" : "INHABILITAR_ARTICULO",
                entidad: "Articulos",
                entidadId: id,
                estado: "OK",
                httpStatus: 200,
                payload: { codigo: artRows[0].Codigo, nombre: artRows[0].Nombre, activo, motivo },
            });

            return res.json({
                mensaje: activo
                    ? `Artículo "${artRows[0].Nombre}" reactivado correctamente.`
                    : `Artículo "${artRows[0].Nombre}" inhabilitado correctamente.`,
                activo,
            });
        } catch (error: any) {
            console.error("Error cambiando estado del artículo:", error?.message);
            return res.status(500).json({ mensaje: "Error al cambiar el estado del artículo.", error: error?.message });
        }
    };
}