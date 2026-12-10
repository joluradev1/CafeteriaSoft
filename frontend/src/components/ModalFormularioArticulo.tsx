import React, { useState, useEffect } from 'react';
import { X, Save, Package, Barcode, Percent, Tag, Edit3, Lock, Info, Loader2, MapPin, Plus } from 'lucide-react';
import api from '../api';
import { handleUppercaseChange } from '../utils/textUtils';
import { ModalGestionUbicaciones } from './ModalGestionUbicaciones';

interface Props {
    abierto: boolean;
    alCerrar: () => void;
    articulo?: any; 
    onSuccess: () => void;
}

export const ModalFormularioArticulo = ({ abierto, alCerrar, articulo, onSuccess }: Props) => {
    const esEdicion = Boolean(articulo);
    const [categorias, setCategorias] = useState<any[]>([]);
    const [ubicaciones, setUbicaciones] = useState<any[]>([]);
    const [mostrarGestionUbicaciones, setMostrarGestionUbicaciones] = useState(false);
    const [cargando, setCargando] = useState(false);
    const [guardando, setGuardando] = useState(false);

    // Datos editables
    const [nombre, setNombre] = useState('');
    const [codigo, setCodigo] = useState('');
    const [esExento, setEsExento] = useState(false);
    const [ubicacionId, setUbicacionId] = useState<string>('');
    const [tipoArticulo, setTipoArticulo] = useState('REVENTA');
    const [unidadMedida, setUnidadMedida] = useState('und');
    const [rendimientoLote, setRendimientoLote] = useState(1);
    const [stockMinimo, setStockMinimo] = useState(0);

    // Campos adicionales solo para MODO CREACIÓN (+ Nuevo Artículo)
    const [categoriaId, setCategoriaId] = useState(1);
    const [utilidadEsperada, setUtilidadEsperada] = useState(30);

    // Información de solo lectura para referencia en MODO EDICIÓN
    const [datosReferencia, setDatosReferencia] = useState<{
        precioVenta: number;
        costoCompra: number;
        categoriaNombre: string;
        existencia: number;
    } | null>(null);

    const cargarUbicaciones = async () => {
        try {
            const res = await api.get('/ubicaciones');
            setUbicaciones(Array.isArray(res.data) ? res.data : []);
        } catch (e) {
            console.error(e);
        }
    };

    // Cargar categorías y ubicaciones
    useEffect(() => {
        if (abierto) {
            cargarUbicaciones();
            if (!esEdicion) {
                api.get('/categorias').then(res => {
                    const cats = res.data || [];
                    setCategorias(cats);
                    if (cats.length > 0 && !categoriaId) {
                        setCategoriaId(cats[0].Id);
                        setUtilidadEsperada(Number(cats[0].PorcentajeUtilidad) || 30);
                    }
                }).catch(console.error);
            }
        }
    }, [abierto, esEdicion]);

    // Cargar datos del artículo al abrir en modo edición
    useEffect(() => {
        if (!abierto) return;

        if (esEdicion && articulo) {
            const artId = Number(articulo.Id || articulo.ArticuloId || articulo.id);
            setNombre((articulo.Nombre || articulo.Producto || '').toUpperCase());
            setCodigo((articulo.Codigo || articulo.codigo || '').toUpperCase());
            setEsExento(Boolean(articulo.EsExento));
            setUbicacionId(articulo.UbicacionId ? String(articulo.UbicacionId) : '');
            setTipoArticulo(articulo.TipoArticulo || 'REVENTA');
            setUnidadMedida(articulo.UnidadMedida || 'und');
            setRendimientoLote(Number(articulo.RendimientoLote || 1));
            setStockMinimo(Number(articulo.StockMinimo || 0));

            // Consultar datos completos y frescos desde la base de datos
            if (artId) {
                setCargando(true);
                api.get(`/articulos/${artId}`)
                    .then(res => {
                        const d = res.data;
                        if (d) {
                            setNombre((d.Nombre || '').toUpperCase());
                            setCodigo((d.Codigo || '').toUpperCase());
                            setEsExento(Boolean(d.EsExento));
                            setUbicacionId(d.UbicacionId ? String(d.UbicacionId) : '');
                            setTipoArticulo(d.TipoArticulo || 'REVENTA');
                            setUnidadMedida(d.UnidadMedida || 'und');
                            setRendimientoLote(Number(d.RendimientoLote || 1));
                            setStockMinimo(Number(d.StockMinimo || 0));
                            setDatosReferencia({
                                precioVenta: Number(d.PrecioVentaUSD ?? d.PrecioVenta ?? 0),
                                costoCompra: Number(d.CostoCompraUSD ?? d.CostoCompra ?? 0),
                                categoriaNombre: d.CategoriaNombre || 'General',
                                existencia: Number(d.Existencia ?? 0)
                            });
                        }
                    })
                    .catch(err => {
                        console.warn("No se pudo cargar el detalle del artículo, usando datos locales:", err);
                        setDatosReferencia({
                            precioVenta: Number(articulo.PrecioVentaUSD ?? articulo.PrecioVenta ?? 0),
                            costoCompra: Number(articulo.CostoCompraUSD ?? articulo.CostoCompra ?? 0),
                            categoriaNombre: articulo.CategoriaNombre || 'General',
                            existencia: Number(articulo.Existencia ?? 0)
                        });
                    })
                    .finally(() => setCargando(false));
            }
        } else {
            // Modo creación limpia
            setNombre('');
            setCodigo('');
            setEsExento(false);
            setUbicacionId('');
            setTipoArticulo('REVENTA');
            setUnidadMedida('und');
            setRendimientoLote(1);
            setStockMinimo(0);
            setCategoriaId(categorias[0]?.Id || 1);
            setUtilidadEsperada(categorias[0]?.PorcentajeUtilidad ? Number(categorias[0].PorcentajeUtilidad) : 30);
            setDatosReferencia(null);
            setCargando(false);
        }
    }, [abierto, articulo, esEdicion]);

    const guardar = async (e: React.FormEvent) => {
        e.preventDefault();
        const nombreFinal = nombre.trim().toUpperCase();
        if (!nombreFinal) {
            alert("El nombre del producto no puede estar vacío.");
            return;
        }

        const codigoFinal = codigo.trim().toUpperCase();
        setGuardando(true);

        try {
            if (esEdicion) {
                const id = Number(articulo?.Id || articulo?.ArticuloId || articulo?.id);
                await api.put(`/articulos/${id}`, {
                    Id: id,
                    Nombre: nombreFinal,
                    Codigo: codigoFinal,
                    EsExento: Boolean(esExento),
                    UbicacionId: ubicacionId ? Number(ubicacionId) : null,
                    TipoArticulo: tipoArticulo,
                    UnidadMedida: unidadMedida,
                    RendimientoLote: Number(rendimientoLote) || 1,
                    StockMinimo: Number(stockMinimo) || 0,
                });
            } else {
                // Modo creación de nuevo artículo: sin costo ni precio de venta iniciales
                await api.post('/articulos', {
                    Nombre: nombreFinal,
                    Codigo: codigoFinal,
                    CategoriaId: Number(categoriaId) || 1,
                    UbicacionId: ubicacionId ? Number(ubicacionId) : null,
                    EsExento: Boolean(esExento),
                    TipoArticulo: tipoArticulo,
                    UnidadMedida: unidadMedida,
                    RendimientoLote: Number(rendimientoLote) || 1,
                    StockMinimo: Number(stockMinimo) || 0,
                    CostoCompra: 0,
                    PrecioVenta: 0,
                    UtilidadEsperada: Number(utilidadEsperada) || 30
                });
            }

            onSuccess();
            alCerrar();
        } catch (error: any) {
            console.error("Error al guardar:", error);
            alert(error.response?.data?.message || "Error al procesar la solicitud");
        } finally {
            setGuardando(false);
        }
    };

    if (!abierto) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-hidden">
            <div className="bg-white w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200 my-auto">
                {/* Cabecera Pinned */}
                <div className="px-5 py-4 bg-slate-800 text-white flex justify-between items-center shrink-0">
                    <h2 className="font-bold flex items-center gap-2.5 text-sm sm:text-base uppercase tracking-tight">
                        <div className={`p-1.5 rounded-lg ${esEdicion ? 'bg-amber-500 text-white' : 'bg-green-500 text-white'}`}>
                            {esEdicion ? <Edit3 size={18} /> : <Package size={18} />}
                        </div>
                        <div>
                            <span>{esEdicion ? 'Editar Artículo' : 'Nuevo Artículo'}</span>
                            <p className="text-[10px] text-slate-300 font-normal capitalize">
                                {esEdicion 
                                    ? 'Modificar Nombre, Código y Tratamiento de Impuesto' 
                                    : 'Registrar un nuevo producto en catálogo'}
                            </p>
                        </div>
                    </h2>
                    <button 
                        type="button"
                        onClick={alCerrar}
                        className="p-1.5 hover:bg-slate-700 text-slate-300 hover:text-white rounded-full transition-colors cursor-pointer"
                    >
                        <X size={20}/>
                    </button>
                </div>

                {/* Formulario con scroll vertical */}
                <form onSubmit={guardar} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4 min-h-0">
                    {cargando ? (
                        <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                            <Loader2 size={28} className="animate-spin text-amber-500" />
                            <span className="text-xs font-semibold">Cargando datos del producto...</span>
                        </div>
                    ) : (
                        <>
                            {/* Nombre del Artículo */}
                            <div>
                                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                    Nombre del Producto / Descripción *
                                </label>
                                <input 
                                    className="w-full p-2.5 sm:p-3 border-2 border-slate-200 rounded-xl outline-none focus:border-amber-500 focus:bg-white bg-slate-50 transition-all uppercase font-bold text-slate-800 text-sm shadow-xs"
                                    placeholder="EJ: IBUPROFENO 600MG X 10 TAB"
                                    value={nombre}
                                    onChange={e => handleUppercaseChange(e, setNombre)}
                                    required
                                    autoFocus
                                />
                                <p className="text-[10px] text-slate-400 mt-1">
                                    Nombre visible en ventas, tickets, facturas e inventario.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {/* Código */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Código / Barras *
                                    </label>
                                    <div className="relative">
                                        <Barcode className="absolute left-3 top-3 text-slate-400" size={16}/>
                                        <input 
                                            className="w-full p-2.5 pl-10 border-2 border-slate-200 rounded-xl outline-none focus:border-amber-500 bg-slate-50 font-mono font-bold text-xs sm:text-sm uppercase transition-all shadow-xs"
                                            placeholder="ART-001"
                                            value={codigo}
                                            onChange={e => handleUppercaseChange(e, setCodigo)}
                                            required={!esEdicion}
                                        />
                                    </div>
                                    <p className="text-[10px] text-slate-400 mt-1">
                                        Identificador de búsqueda o código de barra.
                                    </p>
                                </div>

                                {/* Impuesto (IVA) */}
                                <div>
                                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                                        Tratamiento IVA *
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setEsExento(!esExento)}
                                        className={`w-full p-2.5 border-2 rounded-xl font-bold transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs text-xs sm:text-sm ${
                                            esExento 
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100' 
                                            : 'bg-amber-50 border-amber-300 text-amber-700 hover:bg-amber-100'
                                        }`}
                                    >
                                        <Percent size={15}/>
                                        {esExento ? 'EXENTO (0% IVA)' : 'GRAVABLE (16% IVA)'}
                                    </button>
                                    <p className="text-[10px] text-slate-400 mt-1">
                                        Haga clic para alternar entre Exento y Gravable.
                                    </p>
                                </div>
                            </div>

                            {/* Ubicación Física (Estante / Vitrina / Nevera) */}
                            <div>
                                <div className="flex items-center justify-between mb-1">
                                    <label className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
                                        <MapPin size={13} className="text-indigo-600" /> Ubicación Física (Estante / Vitrina / Nevera)
                                    </label>
                                    <button
                                        type="button"
                                        onClick={() => setMostrarGestionUbicaciones(true)}
                                        className="text-[11px] font-bold text-indigo-600 hover:underline flex items-center gap-0.5 cursor-pointer"
                                    >
                                        <Plus size={12} /> Gestionar Ubicaciones
                                    </button>
                                </div>
                                <select
                                    className="w-full p-2.5 border-2 border-slate-200 rounded-xl outline-none focus:border-indigo-500 bg-slate-50 font-bold text-slate-700 text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
                                    value={ubicacionId}
                                    onChange={(e) => setUbicacionId(e.target.value)}
                                >
                                    <option value="">— Sin Ubicación Asignada —</option>
                                    {ubicaciones.map((u) => (
                                        <option key={u.Id} value={u.Id}>
                                            {u.Nombre}{u.Descripcion ? ` (${u.Descripcion})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {/* Clasificación Cafetería / Heladería */}
                            <div className="p-3.5 bg-amber-50/60 border border-amber-200/80 rounded-2xl space-y-3">
                                <p className="text-[11px] font-black text-amber-800 uppercase tracking-wider">
                                    Clasificación Cafetería / Heladería / Repostería
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] font-black text-amber-900 uppercase mb-1">
                                            Tipo de Mercancía *
                                        </label>
                                        <select
                                            className="w-full p-2.5 border border-amber-300 rounded-xl bg-white font-bold text-slate-800 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                                            value={tipoArticulo}
                                            onChange={e => setTipoArticulo(e.target.value)}
                                        >
                                            <option value="REVENTA">REVENTA DIRECTA (Dulces/Bebidas)</option>
                                            <option value="INSUMO">INSUMO / MATERIA PRIMA (Leche/Café/Helado)</option>
                                            <option value="PREPARADO">PREPARADO AL MOMENTO (Receta/Escandallo)</option>
                                            <option value="PRODUCCION">PRODUCCIÓN INTERNA (Galletas/Tortas)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black text-amber-900 uppercase mb-1">
                                            Unidad de Control *
                                        </label>
                                        <select
                                            className="w-full p-2.5 border border-amber-300 rounded-xl bg-white font-bold text-slate-800 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                                            value={unidadMedida}
                                            onChange={e => setUnidadMedida(e.target.value)}
                                        >
                                            <option value="und">Unidad (und)</option>
                                            <option value="g">Gramos (g)</option>
                                            <option value="kg">Kilogramos (kg)</option>
                                            <option value="ml">Mililitros (ml)</option>
                                            <option value="L">Litros (L)</option>
                                            <option value="oz">Onzas (oz)</option>
                                            <option value="porcion">Porción (porcion)</option>
                                            <option value="bola">Bola de Helado (bola)</option>
                                            <option value="vaso">Vaso / Copa (vaso)</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] font-black text-amber-900 uppercase mb-1">
                                            Rendimiento Estándar de Lote / Receta
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0.01"
                                            className="w-full p-2 border border-amber-300 rounded-xl bg-white font-mono font-bold text-slate-800 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                                            value={rendimientoLote}
                                            onChange={e => setRendimientoLote(Number(e.target.value) || 1)}
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black text-amber-900 uppercase mb-1">
                                            Stock Mínimo para Alerta ({unidadMedida})
                                        </label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            className="w-full p-2 border border-amber-300 rounded-xl bg-white font-mono font-bold text-slate-800 text-xs outline-none focus:ring-2 focus:ring-amber-500"
                                            value={stockMinimo}
                                            onChange={e => setStockMinimo(Number(e.target.value) || 0)}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* SI ES MODO EDICIÓN: Mostrar tarjeta de solo lectura para referencia */}
                            {esEdicion && datosReferencia && (
                                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-2 mt-2">
                                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                                        <Lock size={14} className="text-slate-400" />
                                        <span>Valores Actuales de Referencia (Solo Lectura)</span>
                                    </div>
                                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                                        <div className="bg-white p-2 rounded-xl border border-slate-100 shadow-2xs">
                                            <span className="text-[9px] font-black uppercase text-slate-400 block">Precio Venta</span>
                                            <span className="text-xs sm:text-sm font-black font-mono text-emerald-700">
                                                ${datosReferencia.precioVenta.toFixed(2)}
                                            </span>
                                        </div>
                                        <div className="bg-white p-2 rounded-xl border border-slate-100 shadow-2xs">
                                            <span className="text-[9px] font-black uppercase text-slate-400 block">Costo Compra</span>
                                            <span className="text-xs sm:text-sm font-black font-mono text-slate-700">
                                                ${datosReferencia.costoCompra.toFixed(2)}
                                            </span>
                                        </div>
                                        <div className="bg-white p-2 rounded-xl border border-slate-100 shadow-2xs">
                                            <span className="text-[9px] font-black uppercase text-slate-400 block">Stock Actual</span>
                                            <span className="text-xs sm:text-sm font-black font-mono text-indigo-700">
                                                {datosReferencia.existencia} unid.
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-[10px] text-slate-400 italic flex items-center gap-1 pt-1">
                                        <Info size={11} className="shrink-0 text-slate-400" />
                                        Los costos y precios no se modifican aquí; se conservan 100% intactos en la base de datos.
                                    </p>
                                </div>
                            )}

                            {/* SI ES MODO CREACIÓN: Mostrar Categoría y Nota explicativa */}
                            {!esEdicion && (
                                <>
                                    {/* Categoría */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                                            <Tag size={13} className="text-indigo-600" /> Categoría (Margen Sugerido)
                                        </label>
                                        <select
                                            className="w-full p-2.5 border-2 border-slate-200 rounded-xl outline-none focus:border-indigo-500 bg-slate-50 font-bold text-slate-700 text-xs sm:text-sm transition-all shadow-xs cursor-pointer"
                                            value={categoriaId}
                                            onChange={(e) => {
                                                const catId = Number(e.target.value);
                                                const cat = categorias.find(c => Number(c.Id) === catId);
                                                const nuevaUtilidad = cat?.PorcentajeUtilidad ? Number(cat.PorcentajeUtilidad) : utilidadEsperada;
                                                setCategoriaId(catId);
                                                setUtilidadEsperada(nuevaUtilidad);
                                            }}
                                        >
                                            {categorias.map((c) => (
                                                <option key={c.Id} value={c.Id}>
                                                    {c.Nombre} ({Number(c.PorcentajeUtilidad || 0)}% utilidad base)
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    {/* Nota informativa sobre Costos y Precios */}
                                    <div className="p-3.5 bg-blue-50/70 rounded-2xl border border-blue-200/80 flex items-start gap-2.5 text-xs text-blue-900 mt-1">
                                        <Info size={16} className="text-blue-600 shrink-0 mt-0.5" />
                                        <div className="space-y-0.5">
                                            <p className="font-bold">Costos y Precios de Venta:</p>
                                            <p className="text-[11px] text-blue-700 leading-relaxed">
                                                Al crear el artículo se inicia en catálogo sin costo ni precio. Estos se registrarán automáticamente al ingresar una <strong>Factura de Compra</strong> o a través del módulo <strong>Corregir Precios</strong>.
                                            </p>
                                        </div>
                                    </div>
                                </>
                            )}

                            {/* Botones de acción */}
                            <div className="pt-3 border-t border-slate-100 flex gap-2.5">
                                <button 
                                    type="button" 
                                    onClick={alCerrar}
                                    disabled={guardando}
                                    className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs sm:text-sm rounded-xl transition-all cursor-pointer"
                                >
                                    Cancelar
                                </button>
                                <button 
                                    type="submit" 
                                    disabled={guardando}
                                    className={`flex-[2] text-white py-3 rounded-xl font-bold text-xs sm:text-sm active:scale-[0.98] transition-all flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50 ${
                                        esEdicion 
                                        ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-500/20' 
                                        : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
                                    }`}
                                >
                                    <Save size={18}/>
                                    {guardando 
                                        ? 'Guardando...' 
                                        : (esEdicion ? 'Actualizar Información' : 'Registrar Producto')}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            </div>

            <ModalGestionUbicaciones
                abierto={mostrarGestionUbicaciones}
                alCerrar={() => {
                    setMostrarGestionUbicaciones(false);
                    cargarUbicaciones();
                }}
                onUbicacionesChange={cargarUbicaciones}
            />
        </div>
    );
};