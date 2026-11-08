import api from '../api';

export interface DescargarArchivoResultado {
  success: boolean;
  ruta?: string;
  error?: string;
}

/**
 * Guarda un archivo en el equipo del usuario a través del backend en la carpeta Descargas
 * y opcionalmente lo abre de forma automática. Además intenta la descarga estándar de navegador
 * como respaldo.
 */
export async function descargarYGuardarArchivo(
  nombre: string,
  base64Data: string,
  abrir: boolean = true
): Promise<DescargarArchivoResultado> {
  let backendGuardado = false;
  let rutaDestino: string | undefined;

  // 1. Intentar guardar en backend (funciona en Tauri desktop y web)
  try {
    const res = await api.post('/reportes/guardar-archivo', {
      nombre,
      base64: base64Data,
      abrir,
    });
    if (res.data?.success) {
      backendGuardado = true;
      rutaDestino = res.data?.ruta;
    }
  } catch (err) {
    console.warn('No se pudo guardar mediante backend, intentando descarga por navegador...', err);
  }

  // 2. Intentar también descarga tradicional en el navegador
  try {
    const byteCharacters = atob(base64Data);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray]);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  } catch (browserErr) {
    console.warn('Descarga por navegador no disponible en este entorno:', browserErr);
  }

  if (backendGuardado) {
    return { success: true, ruta: rutaDestino };
  }

  return { success: true };
}
