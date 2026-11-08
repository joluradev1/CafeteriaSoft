import { AppDataSource } from '../src/data-source';

async function migrate() {
  await AppDataSource.initialize();
  console.log('Conectado a la base de datos...');

  // 1. Tabla OfertasPromociones
  const tableCheck = await AppDataSource.query(`
    SELECT * FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_NAME = 'OfertasPromociones'
  `);

  if (tableCheck.length === 0) {
    await AppDataSource.query(`
      CREATE TABLE OfertasPromociones (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Nombre NVARCHAR(150) NOT NULL,
        Tipo NVARCHAR(30) NOT NULL,
        CategoriaId INT NULL FOREIGN KEY REFERENCES Categorias(Id),
        ArticuloId INT NULL FOREIGN KEY REFERENCES Articulos(Id),
        PorcentajeDescuento DECIMAL(5,2) NOT NULL,
        FechaInicio DATETIME NULL,
        FechaFin DATETIME NULL,
        Activo BIT NOT NULL DEFAULT 1,
        FechaCreacion DATETIME DEFAULT GETDATE()
      )
    `);
    console.log('✅ Tabla OfertasPromociones creada exitosamente.');
  } else {
    console.log('ℹ️ Tabla OfertasPromociones ya existe.');
  }

  // 2. Columnas en Ventas
  const colVentas = await AppDataSource.query(`
    SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Ventas'
  `);
  const ventasCols = colVentas.map((c: any) => c.COLUMN_NAME.toLowerCase());

  if (!ventasCols.includes('descuentoporcentaje')) {
    await AppDataSource.query(`
      ALTER TABLE Ventas ADD DescuentoPorcentaje DECIMAL(5,2) CONSTRAINT DF_Ventas_DescuentoPorcentaje DEFAULT 0 NOT NULL
    `);
    console.log('✅ Columna DescuentoPorcentaje añadida a Ventas.');
  }

  if (!ventasCols.includes('descuentousd')) {
    await AppDataSource.query(`
      ALTER TABLE Ventas ADD DescuentoUSD DECIMAL(18,2) CONSTRAINT DF_Ventas_DescuentoUSD DEFAULT 0 NOT NULL
    `);
    console.log('✅ Columna DescuentoUSD añadida a Ventas.');
  }

  if (!ventasCols.includes('adminautorizoid')) {
    await AppDataSource.query(`
      ALTER TABLE Ventas ADD AdminAutorizoId INT NULL
    `);
    console.log('✅ Columna AdminAutorizoId añadida a Ventas.');
  }

  // 3. Columnas en VentasDetalle
  const colDetalle = await AppDataSource.query(`
    SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'VentasDetalle'
  `);
  const detalleCols = colDetalle.map((c: any) => c.COLUMN_NAME.toLowerCase());

  if (!detalleCols.includes('ofertaid')) {
    await AppDataSource.query(`ALTER TABLE VentasDetalle ADD OfertaId INT NULL`);
    console.log('✅ Columna OfertaId añadida a VentasDetalle.');
  }

  if (!detalleCols.includes('preciooriginal')) {
    await AppDataSource.query(`ALTER TABLE VentasDetalle ADD PrecioOriginal DECIMAL(18,2) NULL`);
    console.log('✅ Columna PrecioOriginal añadida a VentasDetalle.');
  }

  if (!detalleCols.includes('descuentooferta')) {
    await AppDataSource.query(`ALTER TABLE VentasDetalle ADD DescuentoOferta DECIMAL(18,2) NULL`);
    console.log('✅ Columna DescuentoOferta añadida a VentasDetalle.');
  }

  console.log('🚀 Migración de Ofertas y Descuentos finalizada exitosamente.');
  await AppDataSource.destroy();
}

migrate().catch((err) => {
  console.error('❌ Error en migración:', err);
  process.exit(1);
});
