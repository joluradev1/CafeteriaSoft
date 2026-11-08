import { AppDataSource } from './data-source';

async function runMigration() {
    try {
        await AppDataSource.initialize();
        console.log('✅ Base de datos conectada.');
        
        await AppDataSource.query(`
            IF COL_LENGTH('Articulos', 'UtilidadEsperada') IS NULL
            BEGIN
                ALTER TABLE Articulos ADD UtilidadEsperada DECIMAL(18,2) NOT NULL DEFAULT 30;
                PRINT 'Columna UtilidadEsperada añadida correctamente.';
            END
            ELSE
            BEGIN
                PRINT 'La columna UtilidadEsperada ya existe.';
            END
        `);
        console.log('✅ Migración ejecutada con éxito.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error ejecutando migración:', error);
        process.exit(1);
    }
}

runMigration();
