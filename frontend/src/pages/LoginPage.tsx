import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import {
  Coffee, User, Lock, ArrowRight, ShieldCheck, Server, Network,
  CheckCircle2, AlertCircle, RefreshCw, RotateCcw, X, Wifi, Database
} from 'lucide-react';
import { ModalConfigDb } from '../components/ModalConfigDb';
import { APP_VERSION } from '../version';
import {
  getServerUrl, setServerUrl, resetServerUrl, testServerConnection,
  formatServerUrl, DEFAULT_API_URL
} from '../api';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loading } = useAuth();
  const { empresa, reloadEmpresa } = useEmpresa();

  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Estado para Configuración de Servidor de Red (Cajas / Terminales)
  const [modalServidorOpen, setModalServidorOpen] = useState(false);
  const [modalDbOpen, setModalDbOpen] = useState(false);
  const [servidorUrlActual, setServidorUrlActual] = useState(getServerUrl());
  const [inputServidor, setInputServidor] = useState('');
  const [probandoConexion, setProbandoConexion] = useState(false);
  const [resultadoPrueba, setResultadoPrueba] = useState<{ success: boolean; mensaje: string; ms?: number } | null>(null);

  const getHostnameFromUrl = (url: string) => {
    try {
      const u = new URL(url);
      return `${u.hostname}${u.port ? ':' + u.port : ''}`;
    } catch {
      return url.replace(/^https?:\/\//, '').split('/')[0] || url;
    }
  };

  const handleAbrirModalServidor = () => {
    setInputServidor(getHostnameFromUrl(servidorUrlActual));
    setResultadoPrueba(null);
    setModalServidorOpen(true);
  };

  const handleProbarConexion = async () => {
    if (!inputServidor.trim()) return;
    setProbandoConexion(true);
    setResultadoPrueba(null);
    const res = await testServerConnection(inputServidor);
    setResultadoPrueba(res);
    setProbandoConexion(false);
  };

  const handleGuardarServidor = async () => {
    const nuevaUrl = setServerUrl(inputServidor.trim());
    setServidorUrlActual(nuevaUrl);
    setModalServidorOpen(false);
    await reloadEmpresa();
  };

  const handleRestablecerLocalhost = async () => {
    const nuevaUrl = resetServerUrl();
    setServidorUrlActual(nuevaUrl);
    setInputServidor('localhost:4000');
    setResultadoPrueba(null);
    await reloadEmpresa();
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      await login(usuario, password);
      navigate('/', { replace: true });
    } catch (err: any) {
      setError(
        err?.response?.data?.mensaje || err?.message || 'Error al iniciar sesión'
      );
    }
  };

  const esLocalhost = servidorUrlActual.includes('localhost') || servidorUrlActual.includes('127.0.0.1');

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#151529] p-6 relative overflow-hidden font-sans">
      {/* BACKGROUND DECORATIONS (VELZON ACCENTS) */}
      <div className="absolute top-1/4 -left-20 w-96 h-96 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-1/4 -right-20 w-96 h-96 bg-purple-600/15 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-slate-100 p-8 z-10 relative">
        {/* BOTÓN SUPERIOR CONFIGURACIÓN DE RED / SERVIDOR */}
        <div className="absolute top-4 right-4">
          <button
            type="button"
            onClick={handleAbrirModalServidor}
            className={`flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1.5 rounded-xl border transition-all cursor-pointer shadow-2xs ${
              esLocalhost
                ? 'bg-slate-50 border-slate-200 text-slate-500 hover:text-indigo-600 hover:border-indigo-200'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
            }`}
            title="Configurar IP del Servidor Central"
          >
            <Server size={13} className={esLocalhost ? 'text-slate-400' : 'text-emerald-600'} />
            <span className="font-mono text-[10px]">
              {getHostnameFromUrl(servidorUrlActual)}
            </span>
          </button>
        </div>

        {/* LOGO BRAND HEADER */}
        <div className="flex flex-col items-center text-center mb-8 pt-2">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 flex items-center justify-center text-white shadow-xl shadow-amber-500/25 mb-4">
            <Coffee size={30} className="stroke-[2.5]" />
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight">
            {empresa.nombreTienda || 'CAFETERIA SOFT'}
          </h1>
          <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
            {empresa.sloganTienda || 'Café, Helados & Dulces'}
          </p>
        </div>

        {/* LOGIN FORM */}
        <form onSubmit={submit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">
              Usuario de Acceso
            </label>
            <div className="relative">
              <User
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                placeholder="Ingresa tu usuario"
                value={usuario}
                onChange={(e) => setUsuario(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1.5">
              Contraseña
            </label>
            <div className="relative">
              <Lock
                size={18}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="password"
                className="w-full pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-600 text-xs font-bold flex items-center gap-2">
              <ShieldCheck size={16} />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold py-3.5 px-4 rounded-xl shadow-lg shadow-indigo-500/25 transition-all active:scale-[0.99] flex items-center justify-center gap-2 text-xs tracking-wide uppercase disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Validando...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                Iniciar Sesión
                <ArrowRight size={16} />
              </span>
            )}
          </button>
        </form>

        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-medium">
          <p className="flex items-center gap-1.5">
            <span>© {new Date().getFullYear()} Cafeteria Soft</span>
            <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
              v{APP_VERSION}
            </span>
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setModalDbOpen(true)}
              className="flex items-center gap-1 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer font-medium"
              title="Configurar servidor y nombre de la base de datos SQL Server"
            >
              <Database size={12} />
              <span>Base de Datos</span>
            </button>
            <button
              type="button"
              onClick={handleAbrirModalServidor}
              className="flex items-center gap-1 text-slate-400 hover:text-indigo-600 transition-colors cursor-pointer font-medium"
              title="Configurar IP del servidor para terminales en red"
            >
              <Wifi size={12} />
              <span>Configurar IP</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODAL CONFIGURACIÓN DE BASE DE DATOS */}
      <ModalConfigDb
        isOpen={modalDbOpen}
        onClose={() => setModalDbOpen(false)}
        onSaved={async (nuevaDb) => {
          await reloadEmpresa();
        }}
      />

      {/* MODAL CONFIGURACIÓN DE IP DEL SERVIDOR */}
      {modalServidorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            {/* Encabezado */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-indigo-50 to-purple-50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-indigo-600 text-white rounded-2xl shadow-xs">
                  <Network size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">Conexión al Servidor</h3>
                  <p className="text-xs text-slate-500 font-medium">Configuración para equipos y cajas en red</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalServidorOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-white/80 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Contenido */}
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Si esta computadora es una <strong>caja o terminal cliente</strong>, ingresa la dirección IP de la computadora principal (Servidor) donde está la base de datos.
              </p>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                  Dirección IP o Nombre del Servidor
                </label>
                <div className="relative">
                  <Server size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    autoFocus
                    className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-slate-400"
                    placeholder="Ej. 192.168.1.100 o localhost"
                    value={inputServidor}
                    onChange={(e) => {
                      setInputServidor(e.target.value);
                      setResultadoPrueba(null);
                    }}
                  />
                </div>
                <div className="text-[10px] text-slate-400 font-mono mt-1.5 truncate">
                  URL resultante: {formatServerUrl(inputServidor || 'localhost')}
                </div>
              </div>

              {/* Botón Probar Conexión */}
              <div>
                <button
                  type="button"
                  onClick={handleProbarConexion}
                  disabled={probandoConexion || !inputServidor.trim()}
                  className="w-full py-2 px-3 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold rounded-xl text-xs border border-slate-200 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {probandoConexion ? (
                    <>
                      <RefreshCw size={14} className="animate-spin text-indigo-600" />
                      <span>Probando comunicación con {inputServidor}...</span>
                    </>
                  ) : (
                    <>
                      <Wifi size={14} />
                      <span>Probar Conexión con el Servidor</span>
                    </>
                  )}
                </button>
              </div>

              {/* Resultado de la Prueba */}
              {resultadoPrueba && (
                <div
                  className={`p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2.5 animate-fadeIn ${
                    resultadoPrueba.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {resultadoPrueba.success ? (
                    <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold">
                      {resultadoPrueba.success ? 'Conexión Exitosa' : 'Fallo de Conexión'}
                    </div>
                    <div className="text-[11px] mt-0.5">{resultadoPrueba.mensaje}</div>
                  </div>
                </div>
              )}

              {/* Acciones del Modal */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleRestablecerLocalhost}
                  className="flex items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                  title="Restablecer a equipo local (localhost:4000)"
                >
                  <RotateCcw size={12} />
                  <span>Usar Localhost</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalServidorOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleGuardarServidor}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors cursor-pointer"
                  >
                    Guardar y Conectar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

