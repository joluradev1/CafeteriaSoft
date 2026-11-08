import React, { useState, useEffect } from 'react';
import { ShieldCheck, Percent, Lock, AlertCircle, X, Check } from 'lucide-react';
import api from '../api';
import { NumericInput } from './NumericInput';

interface AdminUser {
    id: number;
    usuario: string;
}

interface Props {
    abierto: boolean;
    subtotalUSD: number;
    descuentoActualUSD?: number;
    descuentoActualPorcentaje?: number;
    onCerrar: () => void;
    onDescuentoAplicado: (data: {
        porcentaje: number;
        descuentoUSD: number;
        adminAutorizador: { id: number; usuario: string };
        adminClave: string;
    }) => void;
    onQuitarDescuento?: () => void;
}

export const ModalAutorizarDescuentoUSD: React.FC<Props> = ({
    abierto,
    subtotalUSD,
    descuentoActualUSD = 0,
    descuentoActualPorcentaje = 0,
    onCerrar,
    onDescuentoAplicado,
    onQuitarDescuento,
}) => {
    const [porcentaje, setPorcentaje] = useState<string>(
        descuentoActualPorcentaje > 0 ? String(descuentoActualPorcentaje) : '5'
    );
    const [claveAdmin, setClaveAdmin] = useState<string>('');
    const [adminSeleccionado, setAdminSeleccionado] = useState<string>('');
    const [administradores, setAdministradores] = useState<AdminUser[]>([]);
    const [loadingAdmins, setLoadingAdmins] = useState(false);
    const [validando, setValidando] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    useEffect(() => {
        if (abierto) {
            setErrorMsg(null);
            setClaveAdmin('');
            cargarAdministradores();
            if (descuentoActualPorcentaje > 0) {
                setPorcentaje(String(descuentoActualPorcentaje));
            } else {
                setPorcentaje('5');
            }
        }
    }, [abierto, descuentoActualPorcentaje]);

    const cargarAdministradores = async () => {
        setLoadingAdmins(true);
        try {
            const res = await api.get('/auth/administradores');
            if (Array.isArray(res.data) && res.data.length > 0) {
                setAdministradores(res.data);
                setAdminSeleccionado(String(res.data[0].id));
            }
        } catch (err) {
            console.warn('No se pudo cargar la lista de administradores:', err);
        } finally {
            setLoadingAdmins(false);
        }
    };

    if (!abierto) return null;

    const porcNum = parseFloat(porcentaje.replace(',', '.')) || 0;
    const montoDescontadoUSD = Math.min(subtotalUSD, (subtotalUSD * porcNum) / 100);
    const totalConDescuentoUSD = Math.max(0, subtotalUSD - montoDescontadoUSD);

    const presetPercentages = [3, 5, 10, 15, 20];

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);

        if (porcNum <= 0 || porcNum > 100) {
            setErrorMsg('El porcentaje de descuento debe ser mayor a 0% y menor o igual a 100%.');
            return;
        }

        if (!claveAdmin.trim()) {
            setErrorMsg('Debe ingresar la clave de un usuario administrador.');
            return;
        }

        setValidando(true);
        try {
            const payload: any = { clave: claveAdmin };
            if (adminSeleccionado) {
                payload.adminId = Number(adminSeleccionado);
            }

            const res = await api.post('/auth/verificar-admin', payload);
            if (res.data?.valido && res.data?.admin) {
                onDescuentoAplicado({
                    porcentaje: porcNum,
                    descuentoUSD: montoDescontadoUSD,
                    adminAutorizador: res.data.admin,
                    adminClave: claveAdmin,
                });
                onCerrar();
            } else {
                setErrorMsg('Clave de administrador incorrecta.');
            }
        } catch (err: any) {
            console.error('Error al autorizar descuento:', err);
            setErrorMsg(err.response?.data?.mensaje || 'Clave de administrador incorrecta o no autorizada.');
        } finally {
            setValidando(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col border border-emerald-100 animate-fadeIn">
                {/* Header */}
                <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 p-5 text-white flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-white/10 rounded-xl">
                            <ShieldCheck size={24} className="text-emerald-200" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black tracking-tight">Descuento en Dólares (USD)</h2>
                            <p className="text-xs text-emerald-200">Requiere autorización por clave de administrador</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onCerrar}
                        className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Formulario */}
                <form onSubmit={handleSubmit} className="p-6 space-y-5">
                    {/* Resumen de montos */}
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
                        <div className="flex justify-between items-center text-xs font-semibold text-slate-500">
                            <span>Subtotal Venta:</span>
                            <span className="font-mono font-bold text-slate-700 text-sm">${subtotalUSD.toFixed(2)} USD</span>
                        </div>
                        <div className="flex justify-between items-center text-xs font-semibold text-emerald-700">
                            <span>Descuento ({porcNum.toFixed(1)}%):</span>
                            <span className="font-mono font-bold text-sm">-${montoDescontadoUSD.toFixed(2)} USD</span>
                        </div>
                        <div className="border-t border-slate-200 pt-2 flex justify-between items-center text-sm font-black text-slate-900">
                            <span>Total Final a Cobrar:</span>
                            <span className="font-mono text-emerald-700 text-lg">${totalConDescuentoUSD.toFixed(2)} USD</span>
                        </div>
                    </div>

                    {/* Selector de Porcentaje */}
                    <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                            <Percent size={14} className="text-emerald-600" />
                            Porcentaje de Descuento
                        </label>

                        {/* Chips con valores rápidos */}
                        <div className="grid grid-cols-5 gap-1.5 mb-2.5">
                            {presetPercentages.map((p) => {
                                const activo = porcNum === p;
                                return (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => setPorcentaje(String(p))}
                                        className={`py-1.5 rounded-lg text-xs font-bold font-mono transition-all border ${
                                            activo
                                                ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs scale-102'
                                                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50'
                                        }`}
                                    >
                                        {p}%
                                    </button>
                                );
                            })}
                        </div>

                        <div className="relative">
                            <NumericInput
                                min="0"
                                max="100"
                                step="0.5"
                                placeholder="0"
                                value={porcentaje}
                                onChange={(e) => setPorcentaje(e.target.value)}
                                className="w-full text-center font-mono font-black text-2xl border-2 border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/20 rounded-xl p-2.5 outline-none transition-all"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 font-black text-lg font-mono">
                                %
                            </span>
                        </div>
                    </div>

                    {/* Autorización de Administrador */}
                    <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-4 space-y-3">
                        <div className="flex items-center gap-2 text-amber-900 font-bold text-xs uppercase tracking-wider">
                            <Lock size={14} className="text-amber-700" />
                            <span>Autorización de Administrador</span>
                        </div>

                        {administradores.length > 0 && (
                            <div>
                                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                    Administrador que autoriza:
                                </label>
                                <select
                                    className="w-full border border-amber-300/80 rounded-lg p-2 text-xs font-bold text-slate-800 bg-white outline-none focus:ring-2 focus:ring-amber-400"
                                    value={adminSeleccionado}
                                    onChange={(e) => setAdminSeleccionado(e.target.value)}
                                    disabled={loadingAdmins}
                                >
                                    {administradores.map((adm) => (
                                        <option key={adm.id} value={adm.id}>
                                            {adm.usuario.toUpperCase()}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                                Clave del Administrador:
                            </label>
                            <input
                                type="password"
                                placeholder="Ingrese clave para autorizar..."
                                value={claveAdmin}
                                onChange={(e) => setClaveAdmin(e.target.value)}
                                autoFocus
                                className="w-full border border-amber-300 rounded-lg p-2.5 text-sm font-mono bg-white outline-none focus:ring-2 focus:ring-amber-500"
                            />
                        </div>
                    </div>

                    {/* Mensaje de error */}
                    {errorMsg && (
                        <div className="bg-red-50 border border-red-200 text-red-700 p-3 rounded-xl text-xs font-semibold flex items-center gap-2 animate-shake">
                            <AlertCircle size={16} className="text-red-600 shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {/* Botones de acción */}
                    <div className="space-y-2 pt-1">
                        <button
                            type="submit"
                            disabled={validando || !claveAdmin.trim() || porcNum <= 0}
                            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-98 cursor-pointer"
                        >
                            {validando ? (
                                <span>Verificando autorización...</span>
                            ) : (
                                <>
                                    <Check size={18} />
                                    <span>AUTORIZAR Y APLICAR DESCUENTO</span>
                                </>
                            )}
                        </button>

                        {descuentoActualUSD > 0 && onQuitarDescuento && (
                            <button
                                type="button"
                                onClick={() => {
                                    onQuitarDescuento();
                                    onCerrar();
                                }}
                                className="w-full py-2 text-xs font-bold text-red-600 hover:text-red-800 hover:bg-red-50 rounded-lg transition-colors"
                            >
                                Quitar Descuento Aplicado
                            </button>
                        )}
                    </div>
                </form>
            </div>
        </div>
    );
};
