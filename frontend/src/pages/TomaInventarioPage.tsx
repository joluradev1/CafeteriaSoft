import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import api from '../api';
import {
  ClipboardCheck,
  ChevronRight,
  Barcode,
  MapPin,
  Plus,
  CheckCircle2,
  XCircle,
  Search,
  EyeOff,
  Download,
  FileText,
  ArrowLeft,
  Play,
  Loader2,
  PackageX,
} from 'lucide-react';
import { useCurrency } from '../context/CurrencyContext';
import { useCustomDialog } from '../context/CustomDialogContext';
import { ModalGestionUbicaciones } from '../components/ModalGestionUbicaciones';

export const TomaInventarioPage: React.FC = () => {
  const { formatPrecio } = useCurrency();
  const { toast, showConfirm } = useCustomDialog();

  const [sesiones, setSesiones] = useState<any[]>([]);
  const [ubicaciones, setUbicaciones] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [cargando, setCargando] = useState(false);

  // Nueva sesión
  const [almacenId, setAlmacenId] = useState<number>(4);
  const [ubicacionId, setUbicacionId] = useState<string>('');
  const [categoriaId, setCategoriaId] = useState<string>('');
  const [modoCiego, setModoCiego] = useState<boolean>(false);
  const [observacion, setObservacion] = useState<string>('');
  const [creando, setCreando] = useState(false);

  // Sesión activa
  const [tomaActiva, setTomaActiva] = useState<any | null>(null);
  const [items, setItems] = useState<any[]>([]);
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'CONTADOS' | 'PENDIENTES' | 'DIFERENCIAS'>('TODOS');
  const [busqueda, setBusqueda] = useState('');
  const [aplicando, setAplicando] = useState(false);

  // Escáner rápido
  const [scanInput, setScanInput] = useState('');
  const [ultimoEscaneado, setUltimoEscaneado] = useState<any | null>(null);
  const scanRef = useRef<HTMLInputElement>(null);

  // Modal ubicaciones
  const [modalUbicacionesOpen, setModalUbicacionesOpen] = useState(false);

  // Filtros de historial de tomas realizadas
  const [filtroFechaDesde, setFiltroFechaDesde] = useState<string>('');
  const [filtroFechaHasta, setFiltroFechaHasta] = useState<string>('');
  const [filtroEstadoSesion, setFiltroEstadoSesion] = useState<'TODAS' | 'EN_PROCESO' | 'APLICADA'>('TODAS');

  const sesionesFiltradas = useMemo(() => {
    return sesiones.filter((s) => {
      if (filtroEstadoSesion !== 'TODAS' && s.Estado !== filtroEstadoSesion) return false;
      const fechaStr = s.FechaInicio ? String(s.FechaInicio).slice(0, 10) : '';
      if (filtroFechaDesde && fechaStr && fechaStr < filtroFechaDesde) return false;
      if (filtroFechaHasta && fechaStr && fechaStr > filtroFechaHasta) return false;
      return true;
    });
  }, [sesiones, filtroEstadoSesion, filtroFechaDesde, filtroFechaHasta]);

  const cargarMaestros = async () => {
    setCargando(true);
    try {
      const [resSes, resUbi, resCat] = await Promise.all([
        api.get('/toma-inventario'),
        api.get('/ubicaciones'),
        api.get('/categorias'),
      ]);
      setSesiones(Array.isArray(resSes.data) ? resSes.data : []);
      setUbicaciones(Array.isArray(resUbi.data) ? resUbi.data : []);
      setCategorias(Array.isArray(resCat.data) ? resCat.data : []);
    } catch (e) {
      console.error('Error cargando datos de toma de inventario:', e);
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargarMaestros();
  }, []);

  const abrirSesion = async (id: number) => {
    setCargando(true);
    try {
      const res = await api.get(`/toma-inventario/${id}`);
      setTomaActiva(res.data.toma);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setUltimoEscaneado(null);
      setBusqueda('');
      setFiltroEstado('TODOS');
      setTimeout(() => scanRef.current?.focus(), 150);
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'No se pudo cargar la sesión', 'Error');
    } finally {
      setCargando(false);
    }
  };

  const iniciarNuevaSesion = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreando(true);
    try {
      const res = await api.post('/toma-inventario', {
        almacenId,
        ubicacionId: ubicacionId ? Number(ubicacionId) : null,
        categoriaId: categoriaId ? Number(categoriaId) : null,
        modoCiego,
        observacion,
      });
      toast.success(`Sesión ${res.data.Codigo} iniciada.`, 'Toma de Inventario');
      setObservacion('');
      await abrirSesion(res.data.Id);
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al iniciar conteo', 'Error');
    } finally {
      setCreando(false);
    }
  };

  const guardarConteoItem = async (
    articuloId: number,
    cantidad: number,
    modo: 'FIJAR' | 'SUMAR' = 'FIJAR',
    nuevaUbicacionId?: number | null
  ) => {
    if (!tomaActiva || tomaActiva.Estado !== 'EN_PROCESO') return;
    try {
      const payload: any = { articuloId, cantidad, modo };
      if (nuevaUbicacionId !== undefined) payload.ubicacionId = nuevaUbicacionId;
      const res = await api.post(`/toma-inventario/${tomaActiva.Id}/contar`, payload);
      const data = res.data;

      setItems((prev) =>
        prev.map((it) =>
          Number(it.ArticuloId) === Number(data.articuloId)
            ? {
                ...it,
                StockSistema: data.stockSistema,
                StockFisico: data.stockFisico,
                Diferencia: data.diferencia,
                ImpactoUSD: data.impactoUSD,
                UbicacionId: data.ubicacionId,
                UbicacionNombre:
                  ubicaciones.find((u) => Number(u.Id) === Number(data.ubicacionId))?.Nombre || it.UbicacionNombre,
                Contado: 1,
              }
            : it
        )
      );
      setUltimoEscaneado(data);
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al guardar conteo', 'Error');
    }
  };

  const handleEscanerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tomaActiva || tomaActiva.Estado !== 'EN_PROCESO') return;
    const raw = scanInput.trim();
    if (!raw) return;

    // Soporta "12*CODIGO" para sumar 12 unidades de golpe o simplemente "CODIGO" para sumar +1
    let cantidadSumar = 1;
    let codigoBuscar = raw;
    if (raw.includes('*')) {
      const [cantPart, ...rest] = raw.split('*');
      const parsed = parseFloat(cantPart.replace(',', '.'));
      if (Number.isFinite(parsed) && parsed > 0 && rest.join('*').trim()) {
        cantidadSumar = parsed;
        codigoBuscar = rest.join('*').trim();
      }
    }

    setScanInput('');
    try {
      const res = await api.post(`/toma-inventario/${tomaActiva.Id}/contar`, {
        codigo: codigoBuscar,
        cantidad: cantidadSumar,
        modo: 'SUMAR',
      });
      const data = res.data;
      setUltimoEscaneado(data);

      // Si el artículo ya estaba en la lista, actualizarlo; si no estaba (por filtro de ubicación), recargar detalle
      const existeEnLista = items.some((it) => Number(it.ArticuloId) === Number(data.articuloId));
      if (existeEnLista) {
        setItems((prev) =>
          prev.map((it) =>
            Number(it.ArticuloId) === Number(data.articuloId)
              ? {
                  ...it,
                  StockSistema: data.stockSistema,
                  StockFisico: data.stockFisico,
                  Diferencia: data.diferencia,
                  ImpactoUSD: data.impactoUSD,
                  Contado: 1,
                }
              : it
          )
        );
      } else {
        await abrirSesion(tomaActiva.Id);
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || `Código "${codigoBuscar}" no encontrado`, 'Escáner');
    } finally {
      scanRef.current?.focus();
    }
  };

  const handleAplicarToma = async () => {
    if (!tomaActiva) return;
    const contados = items.filter((i) => i.Contado === 1);
    if (contados.length === 0) {
      toast.warning('Debes contar al menos un artículo antes de aplicar el inventario.', 'Sin Conteos');
      return;
    }
    const conDiff = contados.filter((i) => Math.abs(Number(i.Diferencia || 0)) > 0.0001);

    const ok = await showConfirm({
      title: 'Finalizar y Aplicar Toma de Inventario',
      message: `Se procesarán ${contados.length} artículo(s) contados (${conDiff.length} con diferencia respecto al sistema).\n\nEl stock en almacén será actualizado con las cantidades físicas contadas. ¿Deseas continuar?`,
      variant: 'warning',
      confirmText: 'Sí, Aplicar al Stock',
      cancelText: 'Seguir Contando',
    });
    if (!ok) return;

    setAplicando(true);
    try {
      const res = await api.post(`/toma-inventario/${tomaActiva.Id}/aplicar`);
      toast.success(res.data.mensaje || 'Toma de inventario aplicada correctamente.', 'Inventario Actualizado');
      await abrirSesion(tomaActiva.Id);
      await cargarMaestros();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al aplicar el inventario', 'Error');
    } finally {
      setAplicando(false);
    }
  };

  const handleCancelarToma = async (id: number) => {
    const ok = await showConfirm({
      title: 'Cancelar Toma en Proceso',
      message: '¿Deseas cancelar esta sesión de conteo? No se modificará el stock del sistema.',
      variant: 'danger',
      confirmText: 'Sí, Cancelar',
      cancelText: 'Volver',
    });
    if (!ok) return;

    try {
      await api.delete(`/toma-inventario/${id}`);
      toast.success('Toma de inventario cancelada.', 'Cancelada');
      setTomaActiva(null);
      await cargarMaestros();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al cancelar', 'Error');
    }
  };

  const exportarExcel = () => {
    if (!tomaActiva) return;
    const rows = items.map((it) => ({
      Codigo: it.Codigo,
      Producto: it.Nombre,
      Ubicacion: it.UbicacionNombre || 'SIN UBICACION',
      Categoria: it.CategoriaNombre || '',
      StockSistema: Number(it.StockSistema || 0),
      StockFisico: it.Contado ? Number(it.StockFisico || 0) : 'SIN CONTAR',
      Diferencia: it.Contado ? Number(it.Diferencia || 0) : 0,
      ImpactoUSD: it.Contado ? Number(it.ImpactoUSD || 0) : 0,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'TomaInventario');
    XLSX.writeFile(wb, `${tomaActiva.Codigo || 'TomaInventario'}.xlsx`);
  };

  const exportarPDF = (soloAjustes = false) => {
    if (!tomaActiva) return;
    const lista = soloAjustes
      ? items.filter((it) => it.Contado === 1 && Math.abs(Number(it.Diferencia || 0)) > 0.0001)
      : items.filter((it) => it.Contado === 1);

    if (lista.length === 0) {
      toast.warning(
        soloAjustes ? 'No hay artículos con diferencia/ajuste en esta toma.' : 'No hay artículos contados para exportar.',
        'Sin Datos'
      );
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'letter' });
    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(
      soloAjustes
        ? `REPORTE DE AJUSTES DE INVENTARIO — ${tomaActiva.Codigo}`
        : `ACTA DE TOMA DE INVENTARIO FÍSICO — ${tomaActiva.Codigo}`,
      14,
      15
    );
    doc.setFontSize(9);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Estado: ${tomaActiva.Estado}  |  Ubicación: ${tomaActiva.UbicacionNombre || 'Todas'}  |  Responsable: ${tomaActiva.UsuarioNombre || 'Sistema'}  |  Generado: ${new Date().toLocaleString()}`,
      14,
      21
    );

    autoTable(doc, {
      startY: 26,
      head: [['#', 'Código', 'Artículo', 'Ubicación', 'Stock Sistema', 'Stock Físico', 'Ajuste (+/-)', 'Impacto USD']],
      body: lista.map((it, idx) => [
        idx + 1,
        it.Codigo || '',
        it.Nombre || '',
        it.UbicacionNombre || 'Sin Ubicación',
        Number(it.StockSistema || 0),
        Number(it.StockFisico || 0),
        `${Number(it.Diferencia || 0) > 0 ? '+' : ''}${Number(it.Diferencia || 0)}`,
        `${Number(it.ImpactoUSD || 0) >= 0 ? '+' : ''}$${Number(it.ImpactoUSD || 0).toFixed(2)}`,
      ]),
      headStyles: { fillColor: [79, 70, 229], textColor: 255, fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 2 },
    });

    doc.save(`${tomaActiva.Codigo}_${soloAjustes ? 'Ajustes' : 'Acta'}.pdf`);
  };

  const resumen = useMemo(() => {
    const contados = items.filter((i) => i.Contado === 1);
    let sobrantes = 0;
    let faltantes = 0;
    let impactoUSD = 0;
    for (const c of contados) {
      const d = Number(c.Diferencia || 0);
      if (d > 0) sobrantes += d;
      if (d < 0) faltantes += Math.abs(d);
      impactoUSD += Number(c.ImpactoUSD || 0);
    }
    return {
      totalLista: items.length,
      totalContados: contados.length,
      sobrantes,
      faltantes,
      impactoUSD,
    };
  }, [items]);

  const itemsFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return items.filter((it) => {
      if (q) {
        const nom = (it.Nombre || '').toLowerCase();
        const cod = (it.Codigo || '').toLowerCase();
        const ubi = (it.UbicacionNombre || '').toLowerCase();
        if (!nom.includes(q) && !cod.includes(q) && !ubi.includes(q)) return false;
      }
      if (filtroEstado === 'CONTADOS') return it.Contado === 1;
      if (filtroEstado === 'PENDIENTES') return it.Contado !== 1;
      if (filtroEstado === 'DIFERENCIAS') return it.Contado === 1 && Math.abs(Number(it.Diferencia || 0)) > 0.0001;
      return true;
    });
  }, [items, busqueda, filtroEstado]);

  // VISTA 1: LISTADO Y CREACIÓN DE SESIONES
  if (!tomaActiva) {
    return (
      <div className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
              <Link to="/dashboard" className="hover:text-indigo-600">Inicio</Link>
              <ChevronRight size={12} />
              <Link to="/inventario" className="hover:text-indigo-600">Inventario</Link>
              <ChevronRight size={12} />
              <span className="text-slate-700">Toma de Inventario</span>
            </div>
            <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
              <ClipboardCheck size={24} className="text-indigo-600" />
              Toma de Inventario Rápido (Conteo Físico)
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Cuenta mercancía por ubicación (estante, vitrina, nevera) o con lector de código de barras. Cada conteo se guarda al instante.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/reportes/articulos-en-cero"
              className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl font-bold text-xs flex items-center gap-2"
            >
              <PackageX size={16} />
              Reporte Artículos en Cero
            </Link>
            <button
              type="button"
              onClick={() => setModalUbicacionesOpen(true)}
              className="px-4 py-2.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl font-bold text-xs flex items-center gap-2 cursor-pointer"
            >
              <MapPin size={16} />
              Gestionar Ubicaciones ({ubicaciones.length})
            </button>
          </div>
        </div>

        {/* FORMULARIO NUEVA SESIÓN */}
        <form onSubmit={iniciarNuevaSesion} className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-sm font-black text-slate-800 uppercase tracking-wide flex items-center gap-2">
            <Plus size={16} className="text-indigo-600" /> Iniciar Nueva Toma de Inventario
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Almacén</label>
              <select
                value={almacenId}
                onChange={(e) => setAlmacenId(Number(e.target.value))}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value={4}>Almacén Central</option>
                <option value={1}>Almacén Sucursal</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">
                Ubicación Física (Estante / Nevera / Vitrina)
              </label>
              <select
                value={ubicacionId}
                onChange={(e) => setUbicacionId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="">Todas las Ubicaciones</option>
                {ubicaciones.map((u) => (
                  <option key={u.Id} value={u.Id}>
                    {u.Nombre} ({u.TotalArticulos || 0} art.)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Categoría (Opcional)</label>
              <select
                value={categoriaId}
                onChange={(e) => setCategoriaId(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
              >
                <option value="">Todas las Categorías</option>
                {categorias.map((c) => (
                  <option key={c.Id} value={c.Id}>{c.Nombre}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-black text-slate-500 uppercase mb-1">Observación / Nota</label>
              <input
                type="text"
                placeholder="Ej: Conteo Nevera 1 turno mañana"
                value={observacion}
                onChange={(e) => setObservacion(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={modoCiego}
                onChange={(e) => setModoCiego(e.target.checked)}
                className="w-4 h-4 rounded accent-indigo-600"
              />
              <EyeOff size={14} className="text-slate-500" />
              Activar Conteo Ciego (oculta el stock del sistema durante el conteo)
            </label>

            <button
              type="submit"
              disabled={creando}
              className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Play size={15} />
              {creando ? 'Iniciando...' : 'Comenzar Conteo Físico'}
            </button>
          </div>
        </form>

        {/* HISTORIAL Y SESIONES EN PROCESO */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-xs font-black text-slate-600 uppercase tracking-wider">
              Reportes de Inventarios Realizados y Sesiones ({sesionesFiltradas.length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={filtroFechaDesde}
                onChange={(e) => setFiltroFechaDesde(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                title="Fecha desde"
              />
              <span className="text-xs text-slate-400 font-bold">a</span>
              <input
                type="date"
                value={filtroFechaHasta}
                onChange={(e) => setFiltroFechaHasta(e.target.value)}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
                title="Fecha hasta"
              />
              <select
                value={filtroEstadoSesion}
                onChange={(e) => setFiltroEstadoSesion(e.target.value as any)}
                className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-700"
              >
                <option value="TODAS">Todos los Estados</option>
                <option value="APLICADA">Aplicadas (Con Ajustes)</option>
                <option value="EN_PROCESO">En Proceso</option>
              </select>
              {(filtroFechaDesde || filtroFechaHasta || filtroEstadoSesion !== 'TODAS') && (
                <button
                  type="button"
                  onClick={() => {
                    setFiltroFechaDesde('');
                    setFiltroFechaHasta('');
                    setFiltroEstadoSesion('TODAS');
                  }}
                  className="text-xs font-bold text-rose-600 hover:underline cursor-pointer"
                >
                  Limpiar
                </button>
              )}
              {cargando && <Loader2 size={15} className="animate-spin text-indigo-600" />}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase">
                  <th className="py-3 px-4">Código</th>
                  <th className="py-3 px-4">Alcance (Ubicación / Cat.)</th>
                  <th className="py-3 px-4 text-center">Estado</th>
                  <th className="py-3 px-4 text-center">Contados</th>
                  <th className="py-3 px-4 text-right">Impacto</th>
                  <th className="py-3 px-4">Fecha / Responsable</th>
                  <th className="py-3 px-4 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {sesionesFiltradas.map((s) => (
                  <tr key={s.Id} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono font-black text-indigo-700">{s.Codigo}</td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-100">
                          {s.UbicacionNombre || 'Todas las Ubicaciones'}
                        </span>
                        {s.CategoriaNombre && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-bold text-[10px]">
                            {s.CategoriaNombre}
                          </span>
                        )}
                      </div>
                      {s.Observacion && <p className="text-[11px] text-slate-500 mt-0.5">{s.Observacion}</p>}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                          s.Estado === 'EN_PROCESO'
                            ? 'bg-amber-100 text-amber-800'
                            : s.Estado === 'APLICADA'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.Estado === 'EN_PROCESO' ? 'En Proceso' : s.Estado}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center font-mono font-bold text-slate-700">
                      {s.TotalArticulosContados || 0}
                    </td>
                    <td className={`py-3 px-4 text-right font-mono font-black ${Number(s.ImpactoFinancieroUSD) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                      {Number(s.ImpactoFinancieroUSD) >= 0 ? '+' : ''}
                      {formatPrecio(Number(s.ImpactoFinancieroUSD || 0))}
                    </td>
                    <td className="py-3 px-4 text-slate-500 text-[11px]">
                      <div className="font-bold text-slate-700">{s.UsuarioNombre || 'Sistema'}</div>
                      <div>{new Date(s.FechaInicio).toLocaleString()}</div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => abrirSesion(s.Id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                            s.Estado === 'EN_PROCESO'
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                          }`}
                        >
                          {s.Estado === 'EN_PROCESO' ? 'Continuar' : 'Ver Acta'}
                        </button>
                        {s.Estado === 'EN_PROCESO' && (
                          <button
                            type="button"
                            onClick={() => handleCancelarToma(s.Id)}
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                            title="Cancelar toma"
                          >
                            <XCircle size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {sesionesFiltradas.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-10 text-center text-slate-400 text-xs">
                      No hay sesiones de toma de inventario registradas todavía.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ModalGestionUbicaciones
          abierto={modalUbicacionesOpen}
          alCerrar={() => setModalUbicacionesOpen(false)}
          onUbicacionesChange={cargarMaestros}
        />
      </div>
    );
  }

  // VISTA 2: CONTEO ACTIVO / ACTA DE TOMA
  const enProceso = tomaActiva.Estado === 'EN_PROCESO';
  const ocultarSistema = Boolean(tomaActiva.ModoCiego) && enProceso;

  return (
    <div className="space-y-5">
      {/* CABECERA DE SESIÓN */}
      <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => {
              setTomaActiva(null);
              cargarMaestros();
            }}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer shrink-0"
            title="Volver al listado"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black text-slate-800 font-mono">{tomaActiva.Codigo}</h1>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-black">
                <MapPin size={11} className="inline mr-1" />
                {tomaActiva.UbicacionNombre || 'Todas las Ubicaciones'}
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                  enProceso ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {enProceso ? 'En Proceso (Auto-guardado)' : tomaActiva.Estado}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              {tomaActiva.Observacion || 'Conteo físico de inventario'} — Almacén #{tomaActiva.AlmacenId}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportarExcel}
            className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download size={15} /> Excel
          </button>
          <button
            type="button"
            onClick={() => exportarPDF(false)}
            className="px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText size={15} /> PDF Acta
          </button>
          <button
            type="button"
            onClick={() => exportarPDF(true)}
            className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            title="Exportar PDF únicamente con los artículos que tuvieron ajuste (+/-)"
          >
            <FileText size={15} /> PDF Solo Ajustes
          </button>
          {enProceso && (
            <button
              type="button"
              onClick={handleAplicarToma}
              disabled={aplicando}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 size={16} />
              {aplicando ? 'Aplicando...' : 'Finalizar y Aplicar al Stock'}
            </button>
          )}
        </div>
      </div>

      {/* KPIs EN TIEMPO REAL */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] font-black text-slate-400 uppercase">Progreso de Conteo</p>
          <p className="text-xl font-black text-slate-800 font-mono mt-1">
            {resumen.totalContados} <span className="text-xs font-semibold text-slate-400">/ {resumen.totalLista}</span>
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] font-black text-emerald-600 uppercase">Sobrantes (+)</p>
          <p className="text-xl font-black text-emerald-700 font-mono mt-1">
            {ocultarSistema ? '•••' : `+${resumen.sobrantes.toLocaleString('es-CO', { maximumFractionDigits: 3 })}`}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] font-black text-rose-600 uppercase">Faltantes (-)</p>
          <p className="text-xl font-black text-rose-700 font-mono mt-1">
            {ocultarSistema ? '•••' : `-${resumen.faltantes.toLocaleString('es-CO', { maximumFractionDigits: 3 })}`}
          </p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <p className="text-[10px] font-black text-indigo-600 uppercase">Impacto Financiero</p>
          <p className={`text-xl font-black font-mono mt-1 ${resumen.impactoUSD < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
            {ocultarSistema ? '•••' : `${resumen.impactoUSD >= 0 ? '+' : ''}${formatPrecio(resumen.impactoUSD)}`}
          </p>
        </div>
      </div>

      {/* BARRA DE ESCÁNER RÁPIDO (SOLO EN PROCESO) */}
      {enProceso && (
        <div className="bg-gradient-to-r from-indigo-900 via-slate-900 to-indigo-950 p-4 rounded-2xl text-white shadow-md space-y-2">
          <form onSubmit={handleEscanerSubmit} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Barcode size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-300" />
              <input
                ref={scanRef}
                type="text"
                value={scanInput}
                onChange={(e) => setScanInput(e.target.value)}
                placeholder="Escanea código de barras (+1 automático) o escribe 12*CODIGO y pulsa Enter..."
                className="w-full pl-10 pr-4 py-3 bg-white/10 border border-white/20 rounded-xl text-sm font-mono font-bold text-white placeholder-indigo-200/70 outline-none focus:ring-2 focus:ring-emerald-400"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-3 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-black text-xs uppercase cursor-pointer shrink-0"
            >
              Sumar Conteo
            </button>
          </form>

          {ultimoEscaneado && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-emerald-500/15 border border-emerald-400/30 px-3 py-1.5 rounded-xl">
              <span>
                ✅ Último contado: <strong className="uppercase">{ultimoEscaneado.nombre}</strong> ({ultimoEscaneado.codigo})
              </span>
              <span className="font-mono font-black text-emerald-300">
                Físico actual: {ultimoEscaneado.stockFisico}
              </span>
            </div>
          )}
        </div>
      )}

      {/* FILTROS Y BÚSQUEDA */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Filtrar lista por nombre, código o ubicación..."
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'TODOS', label: 'Todos' },
            { id: 'PENDIENTES', label: 'Pendientes' },
            { id: 'CONTADOS', label: 'Contados' },
            { id: 'DIFERENCIAS', label: 'Con Diferencia' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltroEstado(f.id as any)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                filtroEstado === f.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* TABLA DE CONTEO */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black text-slate-500 uppercase">
                <th className="py-3 px-4">Artículo</th>
                <th className="py-3 px-4">Ubicación Física</th>
                {!ocultarSistema && <th className="py-3 px-4 text-center">Stock Sistema</th>}
                <th className="py-3 px-4 text-center w-40">Conteo Físico</th>
                {!ocultarSistema && <th className="py-3 px-4 text-center">Diferencia</th>}
                {!ocultarSistema && <th className="py-3 px-4 text-right">Impacto</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {itemsFiltrados.map((it) => {
                const diff = Number(it.Diferencia || 0);
                return (
                  <tr
                    key={it.ArticuloId}
                    className={`transition-colors ${
                      it.Contado === 1
                        ? Math.abs(diff) > 0.0001 && !ocultarSistema
                          ? 'bg-amber-50/40'
                          : 'bg-emerald-50/30'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4">
                      <div className="font-bold text-slate-800 uppercase">{it.Nombre}</div>
                      <div className="text-[10px] font-mono text-slate-500">{it.Codigo}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      {enProceso ? (
                        <select
                          value={it.UbicacionId || ''}
                          onChange={(e) => {
                            const newUbi = e.target.value ? Number(e.target.value) : null;
                            const cantActual = it.Contado === 1 ? Number(it.StockFisico || 0) : Number(it.StockSistema || 0);
                            guardarConteoItem(it.ArticuloId, cantActual, 'FIJAR', newUbi);
                          }}
                          className="p-1.5 bg-white border border-slate-200 rounded-lg text-[11px] font-bold text-slate-700"
                        >
                          <option value="">Sin Ubicación</option>
                          {ubicaciones.map((u) => (
                            <option key={u.Id} value={u.Id}>{u.Nombre}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] font-bold text-indigo-700">
                          {it.UbicacionNombre || 'Sin Ubicación'}
                        </span>
                      )}
                    </td>
                    {!ocultarSistema && (
                      <td className="py-2.5 px-4 text-center font-mono font-bold text-slate-600">
                        {Number(it.StockSistema || 0)}
                      </td>
                    )}
                    <td className="py-2.5 px-4 text-center">
                      {enProceso ? (
                        <input
                          type="number"
                          step="any"
                          min="0"
                          defaultValue={it.Contado === 1 ? it.StockFisico : ''}
                          key={`${it.ArticuloId}-${it.StockFisico}`}
                          placeholder="Contar..."
                          onBlur={(e) => {
                            const val = e.target.value.trim();
                            if (val === '') return;
                            const num = Number(val);
                            if (!isNaN(num) && num >= 0 && (it.Contado !== 1 || Number(it.StockFisico) !== num)) {
                              guardarConteoItem(it.ArticuloId, num, 'FIJAR');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              (e.target as HTMLInputElement).blur();
                            }
                          }}
                          className="w-28 p-1.5 text-center bg-white border-2 border-indigo-200 focus:border-indigo-500 rounded-lg font-mono font-black text-slate-800 outline-none"
                        />
                      ) : (
                        <span className="font-mono font-black text-slate-800">{Number(it.StockFisico || 0)}</span>
                      )}
                    </td>
                    {!ocultarSistema && (
                      <td className="py-2.5 px-4 text-center font-mono font-black">
                        {it.Contado !== 1 ? (
                          <span className="text-slate-300">—</span>
                        ) : Math.abs(diff) < 0.0001 ? (
                          <span className="text-emerald-600">0 (OK)</span>
                        ) : diff > 0 ? (
                          <span className="text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-md">+{diff}</span>
                        ) : (
                          <span className="text-rose-700 bg-rose-100 px-2 py-0.5 rounded-md">{diff}</span>
                        )}
                      </td>
                    )}
                    {!ocultarSistema && (
                      <td className="py-2.5 px-4 text-right font-mono font-bold">
                        {it.Contado !== 1 ? (
                          <span className="text-slate-300">—</span>
                        ) : (
                          <span className={Number(it.ImpactoUSD) < 0 ? 'text-rose-600' : 'text-emerald-600'}>
                            {Number(it.ImpactoUSD) >= 0 ? '+' : ''}
                            {formatPrecio(Number(it.ImpactoUSD || 0))}
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
              {itemsFiltrados.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-slate-400 text-xs">
                    No hay artículos que coincidan con el filtro actual.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default TomaInventarioPage;
