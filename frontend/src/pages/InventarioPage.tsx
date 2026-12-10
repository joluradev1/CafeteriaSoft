import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import {
  Search,
  ChevronRight,
  Filter,
  History,
  Box,
  SlidersHorizontal,
  DollarSign,
  Plus,
  Pencil,
  Tag,
  Sparkles,
  MapPin,
  ClipboardCheck,
  Trash2,
  RotateCcw
} from 'lucide-react';
import { KardexModal } from './KardexModal';
import { ModalFormularioArticulo } from '../components/ModalFormularioArticulo';
import { ModalAjusteInventario } from '../components/ModalAjusteInventario';
import { ModalCorreccionPrecio } from '../components/ModalCorreccionPrecio';
import { ModalGestionCategorias } from '../components/ModalGestionCategorias';
import { ModalGestionOfertas } from '../components/ModalGestionOfertas';
import { ModalGestionUbicaciones } from '../components/ModalGestionUbicaciones';
import { useCurrency } from '../context/CurrencyContext';
import { useAuth } from '../auth/AuthContext';
import { useCustomDialog } from '../context/CustomDialogContext';

export const InventarioPage = () => {
  const { formatPrecio, monedaDefecto } = useCurrency();
  const { auth } = useAuth();
  const { toast, showConfirm } = useCustomDialog();
  const permisos = auth?.permisos || [];
  const roles = auth?.roles || [];
  const esAdmin = permisos.includes('ADMIN_CONFIG') || permisos.includes('INVENTARIO') || roles.includes('ADMIN');

  const [inventario, setInventario] = useState<any[]>([]);
  const [ubicaciones, setUbicaciones] = useState<any[]>([]);
  const [filtroAlmacen, setFiltroAlmacen] = useState('');
  const [filtroUbicacion, setFiltroUbicacion] = useState('');
  const [filtroActivo, setFiltroActivo] = useState<'ACTIVOS' | 'INACTIVOS' | 'TODOS'>('ACTIVOS');
  const [filtroTipo, setFiltroTipo] = useState<string>('TODOS');
  const [busqueda, setBusqueda] = useState('');

  const [kardexAbierto, setKardexAbierto] = useState<{
    id: number;
    nombre: string;
  } | null>(null);

  const [modalArticuloAbierto, setModalArticuloAbierto] = useState(false);
  const [articuloSeleccionado, setArticuloSeleccionado] = useState<any>(null);

  // Estados para modales nuevos
  const [modalAjusteAbierto, setModalAjusteAbierto] = useState(false);
  const [articuloAjuste, setArticuloAjuste] = useState<any>(null);

  const [modalPrecioAbierto, setModalPrecioAbierto] = useState(false);
  const [articuloPrecio, setArticuloPrecio] = useState<any>(null);

  const [modalCategoriasAbierto, setModalCategoriasAbierto] = useState(false);
  const [modalOfertasAbierto, setModalOfertasAbierto] = useState(false);
  const [modalUbicacionesAbierto, setModalUbicacionesAbierto] = useState(false);

  const cargarInventario = async () => {
    try {
      const [resInv, resUbi] = await Promise.all([
        api.get(`/reportes/inventario?almacenId=${filtroAlmacen}`),
        api.get('/ubicaciones').catch(() => ({ data: [] })),
      ]);
      setInventario(resInv.data || []);
      setUbicaciones(Array.isArray(resUbi.data) ? resUbi.data : []);
    } catch (error) {
      console.error('Error al cargar inventario', error);
    }
  };

  const handleEliminarOInhabilitar = async (item: any) => {
    const id = item.ArticuloId || item.Id;
    const ok = await showConfirm({
      title: 'Eliminar / Inhabilitar Artículo',
      message: `¿Qué deseas hacer con "${item.Producto}"?\n\n• Si NO tiene movimientos históricos, se eliminará definitivamente.\n• Si YA tiene compras, ventas, recetas o mermas, se INHABILITARÁ para impedir nuevas compras conservando su historial.`,
      variant: 'danger',
      confirmText: 'Sí, Continuar',
      cancelText: 'Cancelar',
    });
    if (!ok) return;

    try {
      const res = await api.delete(`/articulos/${id}`);
      toast.success(res.data?.mensaje || 'Operación completada.', res.data?.accion === 'ELIMINADO' ? 'Artículo Eliminado' : 'Artículo Inhabilitado');
      await cargarInventario();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al procesar artículo', 'Error');
    }
  };

  const handleReactivar = async (item: any) => {
    const id = item.ArticuloId || item.Id;
    try {
      const res = await api.put(`/articulos/${id}/estado`, { activo: true });
      toast.success(res.data?.mensaje || 'Artículo reactivado.', 'Reactivado');
      await cargarInventario();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al reactivar artículo', 'Error');
    }
  };

  const inventarioFiltrado = inventario.filter((item) => {
    const term = busqueda.toLowerCase();
    const nombre = (item.Producto || '').toLowerCase();
    const codigo = (item.Codigo || item.codigo || '').toLowerCase();
    const ubiNom = (item.UbicacionNombre || '').toLowerCase();
    const coincideTexto = nombre.includes(term) || codigo.includes(term) || ubiNom.includes(term);
    const tipoItem = (item.TipoArticulo || 'REVENTA').toUpperCase();
    const coincideTipo = filtroTipo === 'TODOS' || tipoItem === filtroTipo;

    const estaActivo = item.Activo === undefined ? true : Boolean(item.Activo);
    if (filtroActivo === 'ACTIVOS' && !estaActivo) return false;
    if (filtroActivo === 'INACTIVOS' && estaActivo) return false;

    if (filtroUbicacion === 'SIN_UBICACION' && item.UbicacionId) return false;
    if (filtroUbicacion && filtroUbicacion !== 'SIN_UBICACION' && Number(item.UbicacionId) !== Number(filtroUbicacion)) return false;

    return coincideTexto && coincideTipo;
  });

  useEffect(() => {
    cargarInventario();
  }, [filtroAlmacen]);

  const getEstadoBadge = (estado: string) => {
    switch (estado) {
      case 'CRITICO':
        return 'badge-soft-danger';
      case 'BAJO':
        return 'badge-soft-warning';
      default:
        return 'badge-soft-success';
    }
  };

  const abrirAjusteGeneral = () => {
    setArticuloAjuste(null);
    setModalAjusteAbierto(true);
  };

  const abrirAjusteArticulo = (item: any) => {
    setArticuloAjuste(item);
    setModalAjusteAbierto(true);
  };

  const abrirPrecioGeneral = () => {
    setArticuloPrecio(null);
    setModalPrecioAbierto(true);
  };

  const abrirPrecioArticulo = (item: any) => {
    setArticuloPrecio(item);
    setModalPrecioAbierto(true);
  };

  const abrirNuevoArticulo = () => {
    setArticuloSeleccionado(null);
    setModalArticuloAbierto(true);
  };

  const abrirEditarArticulo = (item: any) => {
    setArticuloSeleccionado({
      ...item,
      Id: item.ArticuloId || item.id || item.Id,
      Nombre: item.Producto || item.Nombre,
      Codigo: item.Codigo || item.codigo
    });
    setModalArticuloAbierto(true);
  };

  return (
    <div className="space-y-6">
      {/* HEADER BREADCRUMB & ACCIONES ADMIN */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link to="/dashboard" className="hover:text-indigo-600">
              Inicio
            </Link>
            <ChevronRight size={12} />
            <span className="text-slate-700">Inventario</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <Box size={24} className="text-indigo-600" />
            Control de Inventario
          </h1>
        </div>

        {/* ACCIONES Y FILTRO */}
        <div className="flex flex-wrap items-center gap-2.5">
          {esAdmin && (
            <>
              <button
                type="button"
                onClick={abrirNuevoArticulo}
                className="px-3.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-all shadow-blue-600/20"
              >
                <Plus size={16} />
                Nuevo Artículo
              </button>

              <button
                type="button"
                onClick={abrirAjusteGeneral}
                className="px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-all shadow-indigo-600/20"
              >
                <SlidersHorizontal size={16} />
                Ajustar Inventario (+ / -)
              </button>

              <button
                type="button"
                onClick={abrirPrecioGeneral}
                className="px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-all shadow-emerald-600/20"
              >
                <DollarSign size={16} />
                Corregir Precios
              </button>

              <button
                type="button"
                onClick={() => setModalCategoriasAbierto(true)}
                className="px-3.5 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/80 rounded-xl font-bold text-xs shadow-xs flex items-center gap-2 transition-all"
              >
                <Tag size={16} />
                Categorías & Márgenes
              </button>

              <button
                type="button"
                onClick={() => setModalOfertasAbierto(true)}
                className="px-3.5 py-2.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/80 rounded-xl font-bold text-xs shadow-xs flex items-center gap-2 transition-all"
              >
                <Sparkles size={16} className="text-amber-600" />
                Ofertas & Promociones
              </button>

              <button
                type="button"
                onClick={() => setModalUbicacionesAbierto(true)}
                className="px-3.5 py-2.5 bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200/80 rounded-xl font-bold text-xs shadow-xs flex items-center gap-2 transition-all"
              >
                <MapPin size={16} className="text-sky-600" />
                Ubicaciones
              </button>

              <Link
                to="/toma-inventario"
                className="px-3.5 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-all"
              >
                <ClipboardCheck size={16} />
                Toma de Inventario
              </Link>
            </>
          )}

          <div className="relative">
            <select
              className="appearance-none bg-slate-100/80 hover:bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold py-2.5 pl-4 pr-10 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all cursor-pointer"
              onChange={(e) => setFiltroAlmacen(e.target.value)}
              value={filtroAlmacen}
            >
              <option value="">Todos los Almacenes</option>
              <option value="4">Almacén Central</option>
              <option value="1">Almacén Sucursal</option>
            </select>
            <Filter
              size={14}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
            />
          </div>
        </div>
      </div>

      {/* SEARCH BAR & SUMMARY */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row items-center gap-4">
          <div className="relative flex-1 w-full">
            <Search
              size={18}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              placeholder="Buscar por nombre de producto, insumo o código..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              value={filtroUbicacion}
              onChange={(e) => setFiltroUbicacion(e.target.value)}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold py-2 px-3 rounded-xl outline-none cursor-pointer"
            >
              <option value="">Todas las Ubicaciones</option>
              <option value="SIN_UBICACION">Sin Ubicación</option>
              {ubicaciones.map((u) => (
                <option key={u.Id} value={u.Id}>📍 {u.Nombre}</option>
              ))}
            </select>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
              {([
                { id: 'ACTIVOS', label: 'Activos' },
                { id: 'INACTIVOS', label: 'Inhabilitados' },
                { id: 'TODOS', label: 'Todos' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFiltroActivo(tab.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                    filtroActivo === tab.id
                      ? 'bg-white text-indigo-700 shadow-2xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <span className="bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200/60 text-xs font-semibold text-slate-500">
              Total Items: <strong className="text-slate-800">{inventarioFiltrado.length}</strong>
            </span>
          </div>
        </div>

        {/* FILTROS POR TIPO DE MERCANCÍA (CAFETERÍA / HELADERÍA) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
          {[
            { id: 'TODOS', label: 'Todos los Ítems' },
            { id: 'REVENTA', label: 'Reventa Directa (Dulces/Bebidas)' },
            { id: 'INSUMO', label: 'Insumos / Materia Prima (Leche/Café/Helado)' },
            { id: 'PREPARADO', label: 'Preparados al Momento (Recetas)' },
            { id: 'PRODUCCION', label: 'Producción Propia (Galletas/Tortas)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFiltroTipo(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                filtroTipo === tab.id
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* TABLE DATA */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-5">Producto</th>
                <th className="py-3.5 px-5">Almacén</th>
                <th className="py-3.5 px-5 text-center">Existencia</th>
                <th className="py-3.5 px-5">Estado</th>
                <th className="py-3.5 px-5 text-right">Precio Venta ({monedaDefecto})</th>
                <th className="py-3.5 px-5 text-right">Valor Inv. ({monedaDefecto})</th>
                <th className="py-3.5 px-5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {inventarioFiltrado.map((item, index) => (
                <tr
                  key={index}
                  className="hover:bg-slate-50/80 transition-colors group"
                >
                  <td className="py-3.5 px-5">
                    <div className="font-bold text-slate-800 uppercase flex items-center gap-2">
                      <span className={item.Activo === false || item.Activo === 0 ? 'line-through text-slate-400' : ''}>
                        {item.Producto}
                      </span>
                      {(item.Activo === false || item.Activo === 0) && (
                        <span className="text-[9px] font-black uppercase bg-rose-100 text-rose-700 border border-rose-200 px-1.5 py-0.5 rounded-md">
                          INHABILITADO
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-1">
                      <span className="text-[10px] font-mono font-bold text-indigo-600 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md">
                        {item.Codigo || item.codigo || 'SIN CÓDIGO'}
                      </span>
                      {item.UbicacionNombre && (
                        <span className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md inline-flex items-center gap-1">
                          <MapPin size={10} /> {item.UbicacionNombre}
                        </span>
                      )}
                      <span
                        className={`text-[9px] font-extrabold px-2 py-0.5 rounded-md border uppercase ${
                          item.TipoArticulo === 'PREPARADO'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : item.TipoArticulo === 'PRODUCCION'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : item.TipoArticulo === 'INSUMO'
                            ? 'bg-sky-50 text-sky-700 border-sky-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {item.TipoArticulo || 'REVENTA'}
                      </span>
                      {Number(item.TotalIngredientesReceta) > 0 && (
                        <span className="text-[9px] font-bold bg-orange-50 text-orange-700 border border-orange-200 px-1.5 py-0.5 rounded-md">
                          {item.TotalIngredientesReceta} ingr.
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3.5 px-5 text-slate-600 font-medium">
                    {item.Almacen}
                  </td>
                  <td className="py-3.5 px-5 text-center font-black text-slate-800 text-sm">
                    {item.TipoArticulo === 'PREPARADO' ? (
                      <span className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-lg">
                        Al Momento (Receta)
                      </span>
                    ) : (
                      <span>
                        {Number(item.Existencia || 0).toLocaleString('es-CO', { maximumFractionDigits: 3 })}{' '}
                        <span className="text-[10px] font-bold text-slate-400">{item.UnidadMedida || 'und'}</span>
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-5">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${getEstadoBadge(
                        item.Estado
                      )}`}
                    >
                      {item.Estado}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono font-black text-indigo-700">
                    {formatPrecio(item.PrecioVentaUSD ?? item.PrecioVenta ?? 0)}
                  </td>
                  <td className="py-3.5 px-5 text-right font-mono font-bold text-slate-700">
                    {formatPrecio(item.ValorInventario)}
                  </td>
                  <td className="py-3.5 px-5 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {/* BOTÓN HISTORIAL KARDEX */}
                      <button
                        type="button"
                        onClick={() =>
                          setKardexAbierto({
                            id: item.ArticuloId,
                            nombre: item.Producto
                          })
                        }
                        title="Ver Historial Kardex"
                        className="btn-soft-primary py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                      >
                        <History size={14} />
                        Historial
                      </button>

                      {/* BOTONES ACCIÓN RÁPIDA ADMIN */}
                      {esAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => abrirEditarArticulo(item)}
                            title="Editar Datos del Artículo (Nombre, Código, Categoría)"
                            className="bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-200 py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all"
                          >
                            <Pencil size={13} />
                            Editar
                          </button>

                          <button
                            type="button"
                            onClick={() => abrirAjusteArticulo(item)}
                            title="Ajustar Existencia (+ / -)"
                            className="bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 border border-slate-200 hover:border-indigo-200 py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all"
                          >
                            <SlidersHorizontal size={13} />
                            Ajustar
                          </button>

                          <button
                            type="button"
                            onClick={() => abrirPrecioArticulo(item)}
                            title="Corregir Precio de Venta"
                            className="bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200 hover:border-emerald-200 py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all"
                          >
                            <DollarSign size={13} />
                            Precio
                          </button>

                          {item.Activo === false || item.Activo === 0 ? (
                            <button
                              type="button"
                              onClick={() => handleReactivar(item)}
                              title="Reactivar artículo para compras y ventas"
                              className="bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer"
                            >
                              <RotateCcw size={13} />
                              Reactivar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleEliminarOInhabilitar(item)}
                              title="Eliminar (si no tiene movimientos) o Inhabilitar (si tiene historial)"
                              className="bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 py-1.5 px-2.5 rounded-lg text-xs font-bold inline-flex items-center gap-1 transition-all cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {inventarioFiltrado.length === 0 && (
          <div className="p-12 text-center text-slate-400 text-xs font-medium">
            No se encontraron productos que coincidan con "{busqueda}"
          </div>
        )}
      </div>

      {/* MODALES */}
      {kardexAbierto && (
        <KardexModal
          articuloId={kardexAbierto.id}
          nombre={kardexAbierto.nombre}
          onClose={() => setKardexAbierto(null)}
        />
      )}

      <ModalFormularioArticulo
        abierto={modalArticuloAbierto}
        alCerrar={() => setModalArticuloAbierto(false)}
        articulo={articuloSeleccionado}
        onSuccess={cargarInventario}
      />

      <ModalAjusteInventario
        abierto={modalAjusteAbierto}
        alCerrar={() => setModalAjusteAbierto(false)}
        articuloInicial={articuloAjuste}
        onSuccess={cargarInventario}
      />

      <ModalCorreccionPrecio
        abierto={modalPrecioAbierto}
        alCerrar={() => setModalPrecioAbierto(false)}
        articuloInicial={articuloPrecio}
        onSuccess={cargarInventario}
      />

      <ModalGestionCategorias
        abierto={modalCategoriasAbierto}
        alCerrar={() => setModalCategoriasAbierto(false)}
        onCategoriasChange={cargarInventario}
      />

      <ModalGestionOfertas
        abierto={modalOfertasAbierto}
        alCerrar={() => setModalOfertasAbierto(false)}
        onOfertasChange={cargarInventario}
      />

      <ModalGestionUbicaciones
        abierto={modalUbicacionesAbierto}
        alCerrar={() => setModalUbicacionesAbierto(false)}
        onUbicacionesChange={cargarInventario}
      />
    </div>
  );
};