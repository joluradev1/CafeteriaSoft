import { AppDataSource } from '../src/data-source';

async function migrate() {
  await AppDataSource.initialize();
  console.log('Conectado a la base de datos...');

  // 1. Agregar columna PorcentajeUtilidad a Categorias si no existe
  const colCheck = await AppDataSource.query(`
    SELECT COLUMN_NAME 
    FROM INFORMATION_SCHEMA.COLUMNS 
    WHERE TABLE_NAME = 'Categorias' AND COLUMN_NAME = 'PorcentajeUtilidad'
  `);

  if (colCheck.length === 0) {
    await AppDataSource.query(`
      ALTER TABLE Categorias 
      ADD PorcentajeUtilidad DECIMAL(5,2) CONSTRAINT DF_Categorias_PorcentajeUtilidad DEFAULT 30.00 NOT NULL
    `);
    console.log('✅ Columna PorcentajeUtilidad añadida a Categorias.');
  } else {
    console.log('ℹ️ Columna PorcentajeUtilidad ya existe en Categorias.');
  }

  // 2. Insertar categorías base si la tabla está vacía
  const count = await AppDataSource.query(`SELECT COUNT(*) as cnt FROM Categorias`);
  if (count[0].cnt === 0) {
    await AppDataSource.query(`
      INSERT INTO Categorias (Codigo, Nombre, Activo, PorcentajeUtilidad) VALUES 
      ('GEN', 'GENERAL', 1, 30.00),
      ('VIV', 'VÍVERES', 1, 25.00),
      ('BEB', 'BEBIDAS Y REFRESCOS', 1, 30.00),
      ('LAC', 'LÁCTEOS Y REFRIGERADOS', 1, 25.00),
      ('ASE', 'ASEO Y LIMPIEZA', 1, 30.00),
      ('GOL', 'GOLOSINAS Y SNACKS', 1, 35.00),
      ('FAR', 'FARMACIA Y CUIDADO PERSONAL', 1, 20.00)
    `);
    console.log('✅ Categorías iniciales creadas exitosamente.');
  } else {
    console.log(`ℹ️ Categorías existentes: ${count[0].cnt}`);
  }

  // 3. Asegurar que los artículos existentes tengan CategoriaId asignado
  const defaultCat = await AppDataSource.query(`SELECT TOP 1 Id FROM Categorias ORDER BY Id ASC`);
  if (defaultCat.length > 0) {
    const catId = defaultCat[0].Id;
    const resUpdate = await AppDataSource.query(`
      UPDATE Articulos 
      SET CategoriaId = @0 
      WHERE CategoriaId IS NULL OR CategoriaId = 0
    `, [catId]);
    console.log(`✅ Artículos actualizados con CategoriaId por defecto (${catId}).`);
  }

  // 4. Mostrar resumen de categorías
  const categorias = await AppDataSource.query(`
    SELECT c.Id, c.Codigo, c.Nombre, c.PorcentajeUtilidad, c.Activo, COUNT(a.Id) as TotalArticulos
    FROM Categorias c
    LEFT JOIN Articulos a ON a.CategoriaId = c.Id
    GROUP BY c.Id, c.Codigo, c.Nombre, c.PorcentajeUtilidad, c.Activo
    ORDER BY c.Nombre ASC
  `);
  console.log('--- RESUMEN CATEGORÍAS ---');
  console.table(categorias);

  await AppDataSource.destroy();
  console.log('Migración completada con éxito.');
}

migrate().catch((err) => {
  console.error('Error durante la migración:', err);
  process.exit(1);
});
