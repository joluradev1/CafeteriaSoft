import axios from 'axios';

export const DEFAULT_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
export const STORAGE_SERVER_URL_KEY = 'ventassoft_server_api_url';

export function getServerUrl(): string {
    const saved = localStorage.getItem(STORAGE_SERVER_URL_KEY);
    return saved ? saved.trim() : DEFAULT_API_URL;
}

export function formatServerUrl(input: string): string {
    let clean = input.trim();
    if (!clean) return DEFAULT_API_URL;

    // Add protocol if missing
    if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
        clean = 'http://' + clean;
    }

    try {
        const parsed = new URL(clean);
        // If no port specified and host is an IP or localhost, default to 4000
        if (!parsed.port && (parsed.hostname === 'localhost' || /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(parsed.hostname))) {
            parsed.port = '4000';
        }
        // Ensure path ends with /api
        let pathname = parsed.pathname.replace(/\/+$/, '');
        if (!pathname.endsWith('/api')) {
            pathname = pathname ? `${pathname}/api` : '/api';
        }
        parsed.pathname = pathname;
        return parsed.toString().replace(/\/+$/, '');
    } catch {
        // Fallback for custom or relative URLs
        if (!clean.endsWith('/api')) {
            clean = clean.replace(/\/+$/, '') + '/api';
        }
        return clean;
    }
}

export function setServerUrl(input: string): string {
    const formatted = formatServerUrl(input);
    localStorage.setItem(STORAGE_SERVER_URL_KEY, formatted);
    api.defaults.baseURL = formatted;
    return formatted;
}

export function resetServerUrl(): string {
    localStorage.removeItem(STORAGE_SERVER_URL_KEY);
    api.defaults.baseURL = DEFAULT_API_URL;
    return DEFAULT_API_URL;
}

export async function testServerConnection(urlToTest: string): Promise<{ success: boolean; mensaje: string; ms?: number }> {
    const formatted = formatServerUrl(urlToTest);
    const start = Date.now();
    try {
        // Test base URL endpoint (/ or /api/config/empresa)
        const res = await axios.get(`${formatted}/config/empresa`, {
            timeout: 5000,
        });
        const ms = Date.now() - start;
        if (res.status === 200) {
            return {
                success: true,
                mensaje: `Conexión establecida con éxito (${ms} ms). Servidor activo.`,
                ms,
            };
        }
        return {
            success: false,
            mensaje: `El servidor respondió con código ${res.status}.`,
        };
    } catch (err: any) {
        if (err.code === 'ECONNABORTED') {
            return { success: false, mensaje: 'Tiempo de espera agotado (timeout de 5s). Verifica la IP y el Firewall.' };
        }
        if (err.code === 'ERR_NETWORK' || !err.response) {
            return {
                success: false,
                mensaje: 'No se pudo conectar al servidor. Verifica que el equipo servidor esté encendido, en la misma red y con el puerto 4000 habilitado en el Firewall.',
            };
        }
        return {
            success: false,
            mensaje: err.response?.data?.mensaje || err.message || 'Error de conexión',
        };
    }
}

const api = axios.create({
    baseURL: getServerUrl(),
});

api.interceptors.request.use((config) => {
    config.baseURL = getServerUrl();
    const token = localStorage.getItem('token');
    if (token) {
        config.headers = config.headers || {};
        (config.headers as any).Authorization = `Bearer ${token}`;
    }
    return config;
});

export default api;