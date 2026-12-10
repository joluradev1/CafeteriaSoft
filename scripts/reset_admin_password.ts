import bcrypt from 'bcrypt';
import { AppDataSource } from '../src/data-source';

async function resetPassword() {
    await AppDataSource.initialize();
    const newPassword = process.argv[2] || 'admin123';
    const newHash = await bcrypt.hash(newPassword, 10);
    
    const res = await AppDataSource.query(
        `UPDATE Usuarios SET PasswordHash = @0, Activo = 1 WHERE Usuario = 'admin'`,
        [newHash]
    );

    console.log(`Contraseña del usuario 'admin' restablecida exitosamente a: '${newPassword}'`);
    await AppDataSource.destroy();
}

resetPassword().catch(console.error);

