import React, { useState, useEffect } from 'react';
import {
  Database, Server, Lock, Eye, EyeOff, CheckCircle2, AlertCircle,
  RefreshCw, Save, X, KeyRound, HardDrive, ShieldAlert, ShieldCheck
} from 'lucide-react';
import api from '../api';

interface ModalConfigDbProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (nuevaDb: string) => void;
}

export function ModalConfigDb({ isOpen, onClose, onSaved }: ModalConfigDbProps) {
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('1433');
  const [username, setUsername] = useState('dashboard');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState('');
  const [claveDev, setClaveDev] = useState('');
  const [mostrarPassword, setMostrarPassword] = useState(false);

  const [cargandoActual, setCargandoActual] = useState(false);
  const [probando, setProbando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [resultadoPrueba, setResultadoPrueba] = useState<{ success: boolean; mensaje: string } | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [basesDisponibles, setBasesDisponibles] = useState<string[]>([]);
  const [estadoConexionActual, setEstadoConexionActual] = useState<boolean | null>(null);

  // Cargar configuración actual al abrir
  useEffect(() => {
    if (isOpen) {
      cargarConfiguracionActual();
      setResultadoPrueba(null);
      setMensajeExito(null);
      setErrorGuardar(null);
      setClaveDev('');
    }
  }, [isOpen]);

  const cargarConfiguracionActual = async () => {
    setCargandoActual(true);
    try {
      const res = await api.get('/config/db');
      if (res.data) {
        setHost(res.data.host || '127.0.0.1');
        setPort(String(res.data.port || 1433));
        setUsername(res.data.username || 'dashboard');
        setDatabase(res.data.database || '');
        setEstadoConexionActual(!!res.data.isConnected);
      }
    } catch (e: any) {
      console.warn('No se pudo cargar la configuración de BD del backend:', e);
    } finally {
      setCargandoActual(false);
    }
  };

  const handleProbarConexion = async () => {
    setProbando(true);
    setResultadoPrueba(null);
    setErrorGuardar(null);
    try {
      const res = await api.post('/config/db/probar', {
        host: host.trim(),
        port: Number(port) || 1433,
        username: username.trim(),
        password: password,
        database: database.trim(),
      });
      setResultadoPrueba(res.data);
      if (res.data.databases && Array.isArray(res.data.databases) && res.data.databases.length > 0) {
        setBasesDisponibles(res.data.databases);
        // Si el campo de base de datos está vacío, preseleccionar la primera o la actual
        if (!database.trim() && res.data.databases.includes('DB_SJQVTA')) {
          setDatabase('DB_SJQVTA');
        }
      }
    } catch (err: any) {
      setResultadoPrueba({
        success: false,
        mensaje: err.response?.data?.mensaje || err.message || 'Error al conectar con SQL Server',
      });
    } finally {
      setProbando(false);
    }
  };

  const handleGuardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!database.trim()) {
      setErrorGuardar('Debes ingresar o seleccionar el nombre de la base de datos.');
      return;
    }

    setGuardando(true);
    setErrorGuardar(null);
    setMensajeExito(null);

    try {
      const res = await api.post('/config/db/guardar', {
        host: host.trim(),
        port: Number(port) || 1433,
        username: username.trim(),
        password: password,
        database: database.trim(),
        claveDev: claveDev.trim(),
      }, {
        headers: claveDev ? { 'x-dev-key': claveDev.trim() } : {}
      });

      if (res.data.success) {
        setMensajeExito(res.data.mensaje || 'Conexión a base de datos actualizada exitosamente.');
        setEstadoConexionActual(true);
        if (onSaved) {
          onSaved(database.trim());
        }
        setTimeout(() => {
          onClose();
        }, 1500);
      } else {
        setErrorGuardar(res.data.mensaje || 'Error al actualizar conexión.');
      }
    } catch (err: any) {
      setErrorGuardar(err.response?.data?.mensaje || err.message || 'Error al guardar configuración.');
    } finally {
      setGuardando(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-6">
        {/* Encabezado */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-slate-900 to-indigo-950 text-white">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 rounded-2xl shadow-inner">
              <Database size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black tracking-tight">Conexión a Base de Datos</h3>
                {estadoConexionActual === true && (
                  <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 text-[10px] font-bold rounded-full border border-emerald-400/30">
                    Conectado
                  </span>
                )}
                {estadoConexionActual === false && (
                  <span className="px-2 py-0.5 bg-rose-500/20 text-rose-300 text-[10px] font-bold rounded-full border border-rose-400/30">
                    Desconectado
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 font-medium">Configuración de SQL Server para este cliente</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Formulario */}
        <form onSubmit={handleGuardar} className="p-6 space-y-4">
          <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl text-xs text-amber-900 flex items-start gap-2.5">
            <HardDrive size={18} className="text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Permite vincular este sistema con la base de datos de cualquier cliente sin recompilar. Al guardar, el backend se reconecta automáticamente en caliente.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Host */}
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Servidor / IP de SQL Server
              </label>
              <div className="relative">
                <Server size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  placeholder="127.0.0.1 o localhost o IP"
                  value={host}
                  onChange={(e) => setHost(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
              </div>
            </div>

            {/* Puerto */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Puerto
              </label>
              <input
                type="number"
                required
                placeholder="1433"
                value={port}
                onChange={(e) => setPort(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Usuario SQL */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Usuario SQL Server
              </label>
              <input
                type="text"
                required
                placeholder="dashboard o sa"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
              />
            </div>

            {/* Contraseña SQL */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Contraseña SQL Server
              </label>
              <div className="relative">
                <input
                  type={mostrarPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-3 pr-9 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setMostrarPassword(!mostrarPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {mostrarPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>
          </div>

          {/* Base de Datos */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-700 uppercase">
                Nombre de la Base de Datos
              </label>
              {basesDisponibles.length > 0 && (
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                  {basesDisponibles.length} bases detectadas en el servidor
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Database size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  list="lista-bases-datos"
                  placeholder="Ej. DB_SJQVTA o DB_CLIENTE"
                  value={database}
                  onChange={(e) => setDatabase(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono font-bold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                />
                <datalist id="lista-bases-datos">
                  {basesDisponibles.map((db) => (
                    <option key={db} value={db} />
                  ))}
                </datalist>
              </div>

              {basesDisponibles.length > 0 && (
                <select
                  value={basesDisponibles.includes(database) ? database : ''}
                  onChange={(e) => {
                    if (e.target.value) setDatabase(e.target.value);
                  }}
                  className="px-3 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer"
                  title="Seleccionar de bases de datos detectadas"
                >
                  <option value="">-- Seleccionar --</option>
                  {basesDisponibles.map((db) => (
                    <option key={db} value={db}>{db}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Clave de Desarrollador / Instalador */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
              <KeyRound size={14} className="text-indigo-600" />
              <span>Clave Maestra de Desarrollador / Instalador</span>
            </label>
            <input
              type="password"
              placeholder="Ingresa clave para autorizar cambio de BD"
              value={claveDev}
              onChange={(e) => setClaveDev(e.target.value)}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 placeholder:text-slate-400"
            />
            <p className="text-[10px] text-slate-400 mt-1">
              Requerida para instalaciones iniciales o cambios técnicos en el cliente.
            </p>
          </div>

          {/* Botón Probar Conexión */}
          <div className="pt-1">
            <button
              type="button"
              onClick={handleProbarConexion}
              disabled={probando || !host.trim() || !username.trim()}
              className="w-full py-2.5 px-4 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold rounded-xl text-xs border border-slate-200 transition-all flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {probando ? (
                <>
                  <RefreshCw size={14} className="animate-spin text-indigo-600" />
                  <span>Probando conexión con SQL Server...</span>
                </>
              ) : (
                <>
                  <Database size={14} />
                  <span>Probar Conexión y Listar Bases de Datos</span>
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
                  {resultadoPrueba.success ? 'Conexión Exitosa con SQL Server' : 'Error de Conexión'}
                </div>
                <div className="text-[11px] mt-0.5">{resultadoPrueba.mensaje}</div>
              </div>
            </div>
          )}

          {/* Mensajes de Guardar */}
          {mensajeExito && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>{mensajeExito}</span>
            </div>
          )}

          {errorGuardar && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span>{errorGuardar}</span>
            </div>
          )}

          {/* Botones de Acción */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={guardando}
              className="px-4 py-2 border border-slate-200 text-slate-600 hover:bg-slate-50 font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardando || !database.trim()}
              className="px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {guardando ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Guardando y Reconectando...</span>
                </>
              ) : (
                <>
                  <Save size={14} />
                  <span>Guardar y Conectar Base de Datos</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
