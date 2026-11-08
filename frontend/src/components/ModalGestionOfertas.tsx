import React, { useState, useEffect } from 'react';
import { Tag, Plus, Trash2, CheckCircle2, XCircle, Calendar, Sparkles, X, Search, Layers, Box } from 'lucide-react';
import api from '../api';
import { NumericInput } from './NumericInput';
import { useCustomDialog } from '../context/CustomDialogContext';

interface Oferta {
    Id: number;
    Nombre: string;
    Tipo: 'CATEGORIA' | 'ARTICULO';
    CategoriaId?: number;
    CategoriaNombre?: string;
    ArticuloId?: number;
    ArticuloNombre?: string;
    ArticuloPrecio?: number;
    PorcentajeDescuento: number;
    FechaInicio?: string;
    FechaFin?: string;
    Activo: boolean | number;
    FechaCreacion?: string;
}

interface Categoria {
    Id: number;
    Nombre: string;
}

interface Articulo {
    Id: number;
    Nombre: string;
    Codigo?: string;
    Precio?: number;
}

interface Props {
    abierto: boolean;
    alCerrar: () => void;
    onOfertasChange?: () => void;
}

export const ModalGestionOfertas: React.FC<Props> = ({ abierto, alCerrar, onOfertasChange }) => {
    const { toast, showConfirm } = useCustomDialog();
    const [ofertas, setOfertas] = useState<Oferta[]>([]);
    const [categorias, setCategorias] = useState<Categoria[]>([]);
    const [articulos, setArticulos] = useState<Articulo[]>([]);
    const [cargando, setCargando] = useState(false);
    const [guardando, setGuardando] = useState(false);
    const [vistaFormulario, setVistaFormulario] = useState(false);

    // Formulario de nueva oferta
    const [nombre, setNombre] = useState('');
    const [tipo, setTipo] = useState<'CATEGORIA' | 'ARTICULO'>('CATEGORIA');
    const [categoriaId, setCategoriaId] = useState<string>('');
    const [articuloId, setArticuloId] = useState<string>('');
    const [porcentajeDescuento, setPorcentajeDescuento] = useState<string>('10');
    const [fechaInicio, setFechaInicio] = useState('');
    const [fechaFin, setFechaFin] = useState('');
    const [busquedaArticulo, setBusquedaArticulo] = useState('');

    useEffect(() => {
        if (abierto) {
            cargarDatos();
        }
    }, [abierto]);

    const cargarDatos = async () => {
        setCargando(true);
        try {
            const [resOfertas, resCategorias, resArticulos] = await Promise.allSettled([
                api.get('/ofertas'),
                api.get('/categorias'),
                api.get('/articulos'),
            ]);

            if (resOfertas.status === 'fulfilled' && Array.isArray(resOfertas.value.data)) {
                setOfertas(resOfertas.value.data);
            } else if (resOfertas.status === 'rejected') {
                console.warn('Error cargando /ofertas:', resOfertas.reason);
            }

            if (resCategorias.status === 'fulfilled' && Array.isArray(resCategorias.value.data)) {
                const cats = resCategorias.value.data;
                setCategorias(cats);
                if (cats.length > 0 && !categoriaId) {
                    setCategoriaId(String(cats[0].Id ?? cats[0].id ?? ''));
                }
            } else if (resCategorias.status === 'rejected') {
                console.error('Error cargando /categorias:', resCategorias.reason);
            }

            if (resArticulos.status === 'fulfilled' && Array.isArray(resArticulos.value.data)) {
                setArticulos(resArticulos.value.data);
            } else if (resArticulos.status === 'rejected') {
                console.warn('Error cargando /articulos:', resArticulos.reason);
            }
        } catch (error) {
            console.error('Error al cargar ofertas/datos:', error);
        } finally {
            setCargando(false);
        }
    };

    const limpiarFormulario = () => {
        setNombre('');
        setTipo('CATEGORIA');
        if (categorias.length > 0) setCategoriaId(String(categorias[0].Id));
        setArticuloId('');
        setPorcentajeDescuento('10');
        setFechaInicio('');
        setFechaFin('');
        setBusquedaArticulo('');
        setVistaFormulario(false);
    };

    const handleCrearOferta = async (e: React.FormEvent) => {
        e.preventDefault();
        const porc = parseFloat(porcentajeDescuento.replace(',', '.'));

        if (!nombre.trim()) {
            return toast.warning('Ingrese un nombre descriptivo para la oferta.', 'Ofertas');
        }

        if (tipo === 'CATEGORIA' && !categoriaId) {
            return toast.warning('Seleccione una categoría para la oferta.', 'Ofertas');
        }

        if (tipo === 'ARTICULO' && !articuloId) {
            return toast.warning('Seleccione un artículo para la oferta.', 'Ofertas');
        }

        if (!porc || porc <= 0 || porc > 100) {
            return toast.warning('El porcentaje de descuento debe ser mayor a 0% y hasta 100%.', 'Ofertas');
        }

        setGuardando(true);
        try {
            await api.post('/ofertas', {
                Nombre: nombre.trim(),
                Tipo: tipo,
                CategoriaId: tipo === 'CATEGORIA' ? Number(categoriaId) : null,
                ArticuloId: tipo === 'ARTICULO' ? Number(articuloId) : null,
                PorcentajeDescuento: porc,
                FechaInicio: fechaInicio ? fechaInicio : null,
                FechaFin: fechaFin ? fechaFin : null,
                Activo: true,
            });

            toast.success('Oferta creada exitosamente.', 'Ofertas');
            limpiarFormulario();
            await cargarDatos();
            if (onOfertasChange) onOfertasChange();
        } catch (err: any) {
            toast.error('Error al crear oferta: ' + (err.response?.data?.mensaje || err.message), 'Ofertas');
        } finally {
            setGuardando(false);
        }
    };

    const handleToggleActivo = async (id: number) => {
        try {
            await api.patch(`/ofertas/${id}/toggle`);
            setOfertas((prev) =>
                prev.map((o) => (o.Id === id ? { ...o, Activo: !o.Activo } : o))
            );
            toast.info('Estado de oferta actualizado.', 'Ofertas');
            if (onOfertasChange) onOfertasChange();
        } catch (err: any) {
            toast.error('Error al cambiar estado de la oferta: ' + (err.response?.data?.mensaje || err.message), 'Ofertas');
        }
    };

    const handleEliminarOferta = async (id: number, nombreOferta: string) => {
        const confirmar = await showConfirm({
            title: 'Eliminar Oferta',
            message: `¿Está seguro de eliminar la oferta "${nombreOferta}"?`,
            variant: 'danger',
            confirmText: 'Sí, Eliminar',
            cancelText: 'Cancelar'
        });

        if (!confirmar) return;

        try {
            await api.delete(`/ofertas/${id}`);
            setOfertas((prev) => prev.filter((o) => o.Id !== id));
            toast.success('Oferta eliminada correctamente.', 'Ofertas');
            if (onOfertasChange) onOfertasChange();
        } catch (err: any) {
            toast.error('Error al eliminar oferta: ' + (err.response?.data?.mensaje || err.message), 'Ofertas');
        }
    };

    const articulosFiltrados = articulos.filter((a) => {
        if (!busquedaArticulo.trim()) return true;
        const q = busquedaArticulo.toLowerCase();
        return (
            (a.Nombre && a.Nombre.toLowerCase().includes(q)) ||
            (a.Codigo && a.Codigo.toLowerCase().includes(q))
        );
    });

    if (!abierto) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] shadow-2xl flex flex-col overflow-hidden border border-amber-100 animate-fadeIn">
                {/* Header */}
                <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-amber-700 p-6 text-white flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 bg-white/10 rounded-2xl backdrop-blur-md">
                            <Tag size={26} className="text-amber-200" />
                        </div>
                        <div>
                            <h2 className="text-xl font-black tracking-tight flex items-center gap-2">
                                Gestión de Ofertas y Promociones
                                <span className="text-xs bg-white/20 text-white px-2.5 py-0.5 rounded-full font-bold font-mono">
                                    {ofertas.length} {ofertas.length === 1 ? 'oferta' : 'ofertas'}
                                </span>
                            </h2>
                            <p className="text-xs text-amber-100 mt-0.5">
                                Aplique descuentos automáticos por categorías o artículos individuales
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={alCerrar}
                        className="text-white/80 hover:text-white p-2 rounded-xl hover:bg-white/10 transition-colors"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Body Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {/* Botón para alternar formulario de creación */}
                    <div className="flex items-center justify-between gap-4">
                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
                            <Sparkles size={16} className="text-amber-600" />
                            {vistaFormulario ? 'Crear Nueva Oferta' : 'Ofertas Activas y Configuradas'}
                        </h3>
                        <button
                            type="button"
                            onClick={() => {
                                if (vistaFormulario) limpiarFormulario();
                                else setVistaFormulario(true);
                            }}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-xs ${
                                vistaFormulario
                                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                                    : 'bg-amber-600 hover:bg-amber-700 text-white'
                            }`}
                        >
                            {vistaFormulario ? (
                                <>
                                    <X size={15} /> Cancelar y Ver Lista
                                </>
                            ) : (
                                <>
                                    <Plus size={16} /> + Nueva Oferta
                                </>
                            )}
                        </button>
                    </div>

                    {/* Formulario de Creación */}
                    {vistaFormulario && (
                        <form
                            onSubmit={handleCrearOferta}
                            className="bg-amber-50/50 border-2 border-amber-200/80 rounded-2xl p-5 space-y-4 animate-fadeIn"
                        >
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                    Nombre de la Oferta / Promoción *
                                </label>
                                <input
                                    type="text"
                                    placeholder="Ej. Promoción Bebidas 15%, Descuento Snacks Fin de Semana..."
                                    value={nombre}
                                    onChange={(e) => setNombre(e.target.value)}
                                    required
                                    className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white outline-none focus:ring-2 focus:ring-amber-500 font-semibold"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {/* Tipo de Aplicación */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                        Aplicar a:
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setTipo('CATEGORIA')}
                                            className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                                                tipo === 'CATEGORIA'
                                                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                                    : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400'
                                            }`}
                                        >
                                            <Layers size={16} /> Toda una Categoría
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setTipo('ARTICULO')}
                                            className={`p-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                                                tipo === 'ARTICULO'
                                                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                                    : 'bg-white text-slate-700 border-slate-300 hover:border-amber-400'
                                            }`}
                                        >
                                            <Box size={16} /> Artículo Individual
                                        </button>
                                    </div>
                                </div>

                                {/* Porcentaje de Descuento */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                        Porcentaje de Descuento (% OFF) *
                                    </label>
                                    <div className="relative">
                                        <NumericInput
                                            min="1"
                                            max="100"
                                            step="1"
                                            placeholder="10"
                                            value={porcentajeDescuento}
                                            onChange={(e) => setPorcentajeDescuento(e.target.value)}
                                            className="w-full border border-slate-300 rounded-xl p-2.5 text-right pr-9 text-lg font-mono font-black text-amber-900 bg-white outline-none focus:ring-2 focus:ring-amber-500"
                                        />
                                        <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold font-mono">
                                            %
                                        </span>
                                    </div>
                                </div>
                            </div>

                            {/* Selección de Categoría o Artículo */}
                            {tipo === 'CATEGORIA' ? (
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                                        Seleccione la Categoría en Oferta *
                                    </label>
                                    <select
                                        value={categoriaId}
                                        onChange={(e) => setCategoriaId(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl p-2.5 text-sm bg-white outline-none focus:ring-2 focus:ring-amber-500 font-bold text-slate-800"
                                    >
                                        {categorias.length === 0 ? (
                                            <option value="">No hay categorías cargadas</option>
                                        ) : (
                                            categorias.map((cat: any) => (
                                                <option key={cat.Id ?? cat.id} value={cat.Id ?? cat.id}>
                                                    {cat.Nombre ?? cat.nombre}
                                                </option>
                                            ))
                                        )}
                                    </select>
                                    <p className="text-[11px] text-slate-500 mt-1">
                                        Todos los artículos que pertenezcan a esta categoría recibirán el descuento automáticamente.
                                    </p>
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                                        Seleccione el Artículo en Oferta *
                                    </label>
                                    <div className="relative">
                                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            placeholder="Filtrar artículo por nombre o código..."
                                            value={busquedaArticulo}
                                            onChange={(e) => setBusquedaArticulo(e.target.value)}
                                            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl outline-none focus:ring-2 focus:ring-amber-500 bg-white"
                                        />
                                    </div>

                                    <select
                                        size={5}
                                        value={articuloId}
                                        onChange={(e) => setArticuloId(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl p-2 text-xs bg-white outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                                    >
                                        {articulosFiltrados.slice(0, 100).map((art: any) => {
                                            const precioVal = art.PrecioVenta ?? art.Precio ?? art.precio ?? null;
                                            return (
                                                <option key={art.Id ?? art.id} value={art.Id ?? art.id} className="p-1.5 hover:bg-amber-100 rounded">
                                                    {art.Nombre ?? art.nombre} {precioVal !== null ? `($${Number(precioVal).toFixed(2)})` : ''}
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>
                            )}

                            {/* Rango de Fechas (Opcional) */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                                        <Calendar size={14} className="text-slate-400" /> Fecha Inicio (Opcional)
                                    </label>
                                    <input
                                        type="date"
                                        value={fechaInicio}
                                        onChange={(e) => setFechaInicio(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl p-2 text-xs bg-white outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                                        <Calendar size={14} className="text-slate-400" /> Fecha Fin (Opcional)
                                    </label>
                                    <input
                                        type="date"
                                        value={fechaFin}
                                        onChange={(e) => setFechaFin(e.target.value)}
                                        className="w-full border border-slate-300 rounded-xl p-2 text-xs bg-white outline-none focus:ring-2 focus:ring-amber-500 font-mono"
                                    />
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={guardando}
                                className="w-full bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl shadow-md transition-all active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <Plus size={18} />
                                <span>{guardando ? 'Guardando Oferta...' : 'CREAR Y ACTIVAR OFERTA'}</span>
                            </button>
                        </form>
                    )}

                    {/* Tabla de Ofertas */}
                    <div className="rounded-2xl border border-slate-200 overflow-hidden bg-white shadow-xs">
                        {cargando ? (
                            <div className="p-8 text-center text-slate-400 text-sm">Cargando ofertas...</div>
                        ) : ofertas.length === 0 ? (
                            <div className="p-8 text-center text-slate-500 space-y-2">
                                <Tag size={36} className="mx-auto text-slate-300" />
                                <p className="font-bold text-sm text-slate-700">No hay ofertas configuradas aún</p>
                                <p className="text-xs text-slate-400">
                                    Haga clic en "+ Nueva Oferta" para agregar promociones por categoría o artículo.
                                </p>
                            </div>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                    <thead className="bg-slate-50 text-[10px] font-black uppercase text-slate-600 border-b border-slate-200">
                                        <tr>
                                            <th className="p-3.5">Oferta</th>
                                            <th className="p-3.5">Aplica a</th>
                                            <th className="p-3.5 text-center">Descuento</th>
                                            <th className="p-3.5 text-center">Estado</th>
                                            <th className="p-3.5 text-center">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                                        {ofertas.map((o) => {
                                            const esActivo = Boolean(o.Activo);
                                            return (
                                                <tr
                                                    key={o.Id}
                                                    className={`hover:bg-slate-50/70 transition-colors ${
                                                        !esActivo ? 'opacity-60 bg-slate-50/30' : ''
                                                    }`}
                                                >
                                                    <td className="p-3.5 font-bold text-slate-900">
                                                        <div className="flex items-center gap-2">
                                                            <span>{o.Nombre}</span>
                                                        </div>
                                                        {(o.FechaInicio || o.FechaFin) && (
                                                            <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                                                                Vigencia: {o.FechaInicio ? o.FechaInicio.substring(0, 10) : 'Siempre'} hasta {o.FechaFin ? o.FechaFin.substring(0, 10) : 'Indefinido'}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5">
                                                        {o.Tipo === 'CATEGORIA' ? (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 font-bold border border-indigo-200/60">
                                                                <Layers size={13} /> {o.CategoriaNombre || `Categoría #${o.CategoriaId}`}
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-700 font-bold border border-teal-200/60">
                                                                <Box size={13} /> {o.ArticuloNombre || `Artículo #${o.ArticuloId}`}
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5 text-center">
                                                        <span className="inline-block px-2.5 py-1 bg-amber-100 text-amber-900 font-mono font-black rounded-lg border border-amber-300">
                                                            {Number(o.PorcentajeDescuento).toFixed(0)}% OFF
                                                        </span>
                                                    </td>
                                                    <td className="p-3.5 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleToggleActivo(o.Id)}
                                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                                                                esActivo
                                                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                                                    : 'bg-slate-200 text-slate-600 hover:bg-slate-300'
                                                            }`}
                                                        >
                                                            {esActivo ? (
                                                                <>
                                                                    <CheckCircle2 size={13} className="text-emerald-600" />
                                                                    <span>Activa</span>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <XCircle size={13} className="text-slate-400" />
                                                                    <span>Pausada</span>
                                                                </>
                                                            )}
                                                        </button>
                                                    </td>
                                                    <td className="p-3.5 text-center">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleEliminarOferta(o.Id, o.Nombre)}
                                                            className="text-red-400 hover:text-red-600 p-1.5 rounded-lg hover:bg-red-50 transition-colors"
                                                            title="Eliminar oferta"
                                                        >
                                                            <Trash2 size={16} />
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
