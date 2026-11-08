import { AppDataSource } from '../src/data-source';

async function check() {
  await AppDataSource.initialize();
  const tables = await AppDataSource.query("SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE'");
  console.log('TABLES:', tables.map((t: any) => t.TABLE_NAME));
  
  const artCols = await AppDataSource.query("SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Articulos'");
  console.log('ARTICULOS COLS:', artCols.map((c: any) => `${c.COLUMN_NAME} (${c.DATA_TYPE})`));

  const hasCategorias = tables.some((t: any) => t.TABLE_NAME.toLowerCase() === 'categorias');
  if (hasCategorias) {
    const catCols = await AppDataSource.query("SELECT COLUMN_NAME, DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Categorias'");
    console.log('CATEGORIAS COLS:', catCols.map((c: any) => `${c.COLUMN_NAME} (${c.DATA_TYPE})`));
    const catRows = await AppDataSource.query("SELECT * FROM Categorias");
    console.log('CATEGORIAS ROWS:', catRows);
  }

  await AppDataSource.destroy();
}

check().catch(console.error);
