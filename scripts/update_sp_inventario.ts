import { AppDataSource } from '../src/data-source';

async function updateSp() {
  await AppDataSource.initialize();
  await AppDataSource.query(`
    ALTER PROCEDURE [dbo].[sp_Reporte_Inventario_Alertas]
        @AlmacenId INT = NULL
    AS
    BEGIN
        SET NOCOUNT ON;
        SELECT 
            A.Id AS ArticuloId,
            A.Codigo,
            A.Nombre AS Producto,
            AL.Nombre AS Almacen,
            S.Existencia,
            CASE 
                WHEN S.Existencia <= 2 THEN 'CRITICO'
                WHEN S.Existencia <= 5 THEN 'BAJO'
                ELSE 'NORMAL'
            END AS Estado,
            (S.Existencia * A.CostoCompra) AS ValorInventario,
            A.PrecioVenta,
            A.PrecioVentaUSD,
            A.PrecioVentaVES,
            A.PrecioVentaCOP,
            A.CostoCompra,
            A.CostoCompraUSD,
            A.UtilidadEsperada,
            A.CategoriaId,
            C.Nombre AS CategoriaNombre,
            CAST(ISNULL(C.PorcentajeUtilidad, 30.00) AS FLOAT) AS CategoriaUtilidad
        FROM Stock S
        INNER JOIN Articulos A ON S.ArticuloId = A.Id
        INNER JOIN Almacenes AL ON S.AlmacenId = AL.Id
        LEFT JOIN Categorias C ON A.CategoriaId = C.Id
        WHERE (@AlmacenId IS NULL OR S.AlmacenId = @AlmacenId)
        ORDER BY S.Existencia ASC; 
    END
  `);
  console.log("SP ALTERED SUCCESSFULLY");
  await AppDataSource.destroy();
}

updateSp().catch(console.error);
