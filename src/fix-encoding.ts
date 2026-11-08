import fs from 'fs';

const path = 'src/controllers/VentaController.ts';
// Read assuming it might be utf-16le or utf8
let buffer = fs.readFileSync(path);

let content = '';
if (buffer[0] === 0xFF && buffer[1] === 0xFE) {
    // UTF-16LE BOM
    content = buffer.toString('utf16le');
} else if (buffer[0] === 0xFE && buffer[1] === 0xFF) {
    // UTF-16BE BOM
    content = buffer.toString('utf16le'); // Not strictly correct but usually it's LE
} else {
    // Just try to read it as utf-16le if it has lots of null bytes, else utf8
    if (buffer.includes(0x00)) {
        content = buffer.toString('utf16le');
    } else {
        content = buffer.toString('utf8');
    }
}

// Remove BOM if present in string
if (content.charCodeAt(0) === 0xFEFF) {
    content = content.substring(1);
}

fs.writeFileSync(path, content, 'utf8');
console.log('Fixed encoding');
