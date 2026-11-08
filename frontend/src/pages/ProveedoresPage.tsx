import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import {
  UserPlus,
  Search,
  Edit2,
  Trash2,
  Globe,
  Phone,
  CreditCard,
  X,
  Save,
  Building2,
  ChevronRight,
  Users
} from 'lucide-react';
import { useCustomDialog } from '../context/CustomDialogContext';
import { handleUppercaseChange } from '../utils/textUtils';

const ProveedoresPage = () => {
  const { toast, showConfirm } = useCustomDialog();
  const [proveedores, setProveedores] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);

  const [form, setForm] = useState({
    Nombre: '',
    NIT: '',
    Telefono: '',
    Direccion: '',
    Email: ''
  });

  useEffect(() => {
    cargarProveedores();
  }, []);

  const cargarProveedores = async () => {
    try {
      const res = await api.get('/proveedores');
      setProveedores(res.data);
    } catch (err) {
      console.error('Error al cargar proveedores', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editandoId) {
        await api.put(`/proveedores/${editandoId}`, form);
        toast.success('Proveedor actualizado con éxito.', 'Proveedores');
      } else {
        await api.post('/proveedores', form);
        toast.success('Proveedor creado con éxito.', 'Proveedores');
      }
      cerrarModal();
      cargarProveedores();
    } catch (err: any) {
      toast.error(err?.response?.data?.mensaje || 'Error al guardar el proveedor', 'Proveedores');
    }
  };

  const eliminarProveedor = async (id: number) => {
    const confirmar = await showConfirm({
      title: 'Eliminar Proveedor',
      message: '¿Estás seguro de que deseas eliminar este proveedor?',
      confirmText: 'Sí, Eliminar',
      cancelText: 'Cancelar',
      variant: 'danger',
    });

    if (confirmar) {
      try {
        await api.delete(`/proveedores/${id}`);
        toast.success('Proveedor eliminado correctamente.', 'Proveedores');
        cargarProveedores();
      } catch (err) {
        toast.error(
          'No se puede eliminar el proveedor (posiblemente tiene compras asociadas)',
          'Operación No Permitida'
        );
      }
    }
  };

  const abrirModal = (prov: any = null) => {
    if (prov) {
      setEditandoId(prov.Id);
      setForm({
        Nombre: prov.Nombre,
        NIT: prov.NIT || '',
        Telefono: prov.Telefono || '',
        Direccion: prov.Direccion || '',
        Email: prov.Email || ''
      });
    } else {
      setEditandoId(null);
      setForm({ Nombre: '', NIT: '', Telefono: '', Direccion: '', Email: '' });
    }
    setIsModalOpen(true);
  };

  const cerrarModal = () => setIsModalOpen(false);

  const proveedoresFiltrados = proveedores.filter(
    (p: any) =>
      p.Nombre.toLowerCase().includes(busqueda.toLowerCase()) ||
      p.NIT?.includes(busqueda)
  );

  return (
    <div className="space-y-6">
      {/* HEADER BREADCRUMB */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-1">
            <Link to="/dashboard" className="hover:text-indigo-600">
              Inicio
            </Link>
            <ChevronRight size={12} />
            <span className="text-slate-700">Proveedores</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <Building2 size={24} className="text-indigo-600" />
            Directorio de Proveedores
          </h1>
        </div>

        <button
          onClick={() => abrirModal()}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-md shadow-indigo-500/20 transition-all active:scale-95 shrink-0"
        >
          <UserPlus size={16} /> Nuevo Proveedor
        </button>
      </div>

      {/* SEARCH BAR */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex items-center gap-3">
        <Search size={18} className="text-slate-400 shrink-0" />
        <input
          type="text"
          placeholder="Buscar proveedor por nombre o NIT..."
          className="w-full bg-transparent outline-none text-xs font-medium text-slate-700 placeholder:text-slate-400"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
        />
      </div>

      {/* TABLE */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3.5 px-5">Proveedor / NIT</th>
                <th className="py-3.5 px-5">Contacto</th>
                <th className="py-3.5 px-5">Ubicación</th>
                <th className="py-3.5 px-5 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {proveedoresFiltrados.map((p: any) => (
                <tr key={p.Id} className="hover:bg-slate-50/80 transition-colors group">
                  <td className="py-3.5 px-5">
                    <p className="font-bold text-slate-800 uppercase">{p.Nombre}</p>
                    <p className="text-[10px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
                      <CreditCard size={11} /> {p.NIT || 'S/N'}
                    </p>
                  </td>
                  <td className="py-3.5 px-5">
                    <p className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Phone size={13} className="text-indigo-500" />{' '}
                      {p.Telefono || '---'}
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium">
                      {p.Email || 'Sin correo'}
                    </p>
                  </td>
                  <td className="py-3.5 px-5 text-slate-600 font-medium italic">
                    <span className="flex items-center gap-1.5">
                      <Globe size={13} className="text-slate-400" />
                      {p.Direccion || 'No registrada'}
                    </span>
                  </td>
                  <td className="py-3.5 px-5 text-center">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        onClick={() => abrirModal(p)}
                        className="btn-soft-primary p-2 rounded-lg"
                        title="Editar Proveedor"
                      >
                        <Edit2 size={15} />
                      </button>
                      <button
                        onClick={() => eliminarProveedor(p.Id)}
                        className="btn-soft-danger p-2 rounded-lg"
                        title="Eliminar Proveedor"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {proveedoresFiltrados.length === 0 && (
          <div className="p-12 text-center text-slate-400 text-xs font-medium">
            No se encontraron proveedores registrados.
          </div>
        )}
      </div>

      {/* MODAL FORM */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex justify-center items-center z-[1000] p-4">
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150"
          >
            <div className="p-5 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
              <h3 className="font-extrabold text-slate-800 flex items-center gap-2 text-sm">
                {editandoId ? (
                  <Edit2 size={18} className="text-indigo-600" />
                ) : (
                  <UserPlus size={18} className="text-emerald-600" />
                )}
                {editandoId ? 'Editar Proveedor' : 'Nuevo Proveedor'}
              </h3>
              <button
                type="button"
                onClick={cerrarModal}
                className="hover:bg-slate-200/80 p-1.5 rounded-lg text-slate-500 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Nombre o Razón Social
                </label>
                <input
                  required
                  type="text"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold uppercase"
                  value={form.Nombre}
                  onChange={(e) =>
                    handleUppercaseChange(e, (val) => setForm((prev) => ({ ...prev, Nombre: val })))
                  }
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    NIT / Documento
                  </label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-mono font-bold"
                    value={form.NIT}
                    onChange={(e) => setForm({ ...form, NIT: e.target.value })}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                    Teléfono
                  </label>
                  <input
                    type="text"
                    className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold"
                    value={form.Telefono}
                    onChange={(e) => setForm({ ...form, Telefono: e.target.value })}
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Correo Electrónico
                </label>
                <input
                  type="email"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold"
                  value={form.Email}
                  onChange={(e) => setForm({ ...form, Email: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">
                  Dirección Física
                </label>
                <input
                  type="text"
                  className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 font-bold"
                  value={form.Direccion}
                  onChange={(e) => setForm({ ...form, Direccion: e.target.value })}
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 flex gap-3">
              <button
                type="button"
                onClick={cerrarModal}
                className="flex-1 py-2.5 text-slate-600 font-bold hover:bg-slate-200/80 rounded-xl transition-all text-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-[2] py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold flex items-center justify-center gap-2 shadow-md shadow-indigo-500/20 transition-all text-xs"
              >
                <Save size={16} />
                {editandoId ? 'Guardar Cambios' : 'Registrar Proveedor'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ProveedoresPage;