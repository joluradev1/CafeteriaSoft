import React, { useState } from 'react';
import api from '../api';
import { NumericInput } from './NumericInput';
import { useAuth } from '../auth/AuthContext';
import { User, LogOut, X, ArrowLeft } from 'lucide-react';

interface Props {
    abierto: boolean;
    onAperturaExitosa: () => void;
    onCancelar?: () => void;
}

export const ModalCajaApertura: React.FC<Props> = ({ abierto, onAperturaExitosa, onCancelar }) => {
    const { auth, logout } = useAuth();
    const [montoInicial, setMontoInicial] = useState<string>('');
    const [loading, setLoading] = useState(false);

    if (!abierto) return null;

    const userRoles = (auth?.roles || []).map((r) => String(r).toUpperCase());
    const userPermisos = (auth?.permisos || []).map((p) => String(p).toUpperCase());
    const esAdmin = userRoles.includes('ADMIN') || userPermisos.includes('ADMIN_CONFIG') || userPermisos.includes('DASHBOARD');
    const usuarioNombre = auth?.usuario?.usuario ? auth.usuario.usuario.toUpperCase() : 'CAJERO';

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        try {
            const parsed = parseFloat(String(montoInicial).replace(',', '.'));
            const monto = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
            await api.post('/cajas/abrir', { montoInicial: monto });
            onAperturaExitosa();
        } catch (error: any) {
            alert("Error: " + (error.response?.data?.mensaje || error.message));
        } finally {
            setLoading(false);
        }
    };

    const handleSalida = () => {
        if (esAdmin && onCancelar) {
            onCancelar();
        } else {
            logout();
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl w-full max-w-sm shadow-2xl overflow-hidden flex flex-col transform transition-all relative border border-slate-100">
                {/* CABECERA */}
                <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-6 text-white text-center relative">
                    <button
                        type="button"
                        onClick={handleSalida}
                        className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer"
                        title={esAdmin ? "Volver al panel" : "Cerrar sesión"}
                    >
                        <X size={16} />
                    </button>

                    <h2 className="text-xl font-black tracking-tight">Apertura de Turno</h2>
                    <p className="text-slate-400 text-xs mt-1">Inicie la sesión de caja para registrar ventas</p>

                    {/* USUARIO IDENTIFICADO */}
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/10 text-xs font-semibold text-slate-200 mt-3 shadow-inner">
                        <User size={13} className="text-indigo-400" />
                        <span>Usuario: <strong className="text-white">{usuarioNombre}</strong></span>
                    </div>
                </div>
                
                {/* FORMULARIO */}
                <form onSubmit={handleSubmit} className="p-6">
                    <div className="mb-5">
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                            Monto Inicial en Caja <span className="text-slate-400 font-normal lowercase">(opcional)</span>
                        </label>
                        <p className="text-[11px] text-slate-500 mb-2">Base en efectivo USD (deje en 0.00 si no hay fondo previo)</p>
                        <div className="relative">
                            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 font-mono font-bold text-lg">$</span>
                            <NumericInput
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                className="w-full text-center text-3xl font-mono font-black border-2 border-slate-200 rounded-2xl p-3.5 pl-8 focus:ring-4 focus:ring-indigo-500/20 focus:border-indigo-600 outline-none text-slate-800"
                                value={montoInicial}
                                onChange={(e) => setMontoInicial(e.target.value)}
                            />
                        </div>
                    </div>
                    
                    <div className="space-y-2.5">
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white font-black py-3.5 rounded-2xl shadow-lg shadow-indigo-600/30 transition-all active:scale-95 disabled:opacity-50 cursor-pointer text-sm"
                        >
                            {loading ? 'Abriendo Turno...' : 'ABRIR CAJA Y EMPEZAR'}
                        </button>

                        {/* BOTÓN CERRAR SESIÓN / CAMBIAR DE USUARIO */}
                        <button
                            type="button"
                            onClick={() => logout()}
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-rose-600 hover:bg-rose-50 border border-rose-200/80 transition-colors text-xs font-bold cursor-pointer"
                        >
                            <LogOut size={14} />
                            <span>Cerrar Sesión (Cambiar de Cajero)</span>
                        </button>

                        {/* BOTÓN VOLVER (SOLO ADMINS CON ACCESO AL DASHBOARD) */}
                        {esAdmin && onCancelar && (
                            <button
                                type="button"
                                onClick={onCancelar}
                                disabled={loading}
                                className="w-full flex items-center justify-center gap-1.5 py-2 text-slate-500 hover:text-slate-800 transition-colors text-xs font-semibold cursor-pointer"
                            >
                                <ArrowLeft size={13} />
                                <span>Volver al Dashboard</span>
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
};
