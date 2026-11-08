import fs from 'fs';

const path = 'src/controllers/VentaController.ts';
let content = fs.readFileSync(path, 'utf8');

content = content.replace(/res\.status\(500\)\.json\(\{ mensaje: "Error al generar correlativo" \}\);\s+\}\s+\}\s+\};/g, 
    'res.status(500).json({ mensaje: "Error al generar correlativo" });\n        }\n    };');

fs.writeFileSync(path, content);
console.log('Fixed');
