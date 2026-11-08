import fs from 'fs';
const path = 'src/controllers/VentaController.ts';
const buffer = fs.readFileSync(path);
console.log(buffer.slice(0, 50).toString('hex'));
console.log(buffer.slice(0, 50).toString('ascii'));
