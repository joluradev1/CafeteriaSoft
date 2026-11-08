import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Truck, 
  TrendingUp, 
  Users,
  Box,
  FileBarChart,
  Wallet,
  Settings,
  LogOut,
  Archive
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';

const Navbar = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { auth, logout } = useAuth();
  const permisos = auth?.permisos || [];

  // Rutas ajustadas con sus respectivos iconos y paths únicos
  const navItems = [
    { name: 'Dashboard', path: '/dashboard', permiso: 'DASHBOARD', icon: <LayoutDashboard size={18} /> },
    { name: 'Proveedores', path: '/proveedores', permiso: 'PROVEEDORES', icon: <Users size={18} /> },
    { name: 'Inventario', path: '/inventario', permiso: 'INVENTARIO', icon: <Box size={18} /> },
    { name: 'Compras', path: '/compras', permiso: 'COMPRAS', icon: <Truck size={18} /> },
    { name: 'Cotizaciones', path: '/ventas', permiso: 'VENTAS', icon: <ShoppingCart size={18} /> },
    { name: 'Historial', path: '/historial', permiso: 'HISTORIAL_FACTURAS', icon: <Archive size={18} /> },
    { name: 'Rentabilidad', path: '/rentabilidad', permiso: 'RENTABILIDAD', icon: <TrendingUp size={18} /> },
    { name: 'Ventas (reporte)', path: '/reportes/ventas-diarias', permiso: 'REPORTE_VENTAS_DIARIAS', icon: <FileBarChart size={18} /> },
    { name: 'Cuadre caja', path: '/reportes/cuadre-caja', permiso: 'REPORTE_CUADRE_CAJA', icon: <Wallet size={18} /> },
    { name: 'Configuración', path: '/config', permiso: 'ADMIN_CONFIG', icon: <Settings size={18} /> },
  ];

  return (
    <nav className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 z-50 shadow-sm">
      {/* LOGO SECCIÓN */}
      <div className="flex items-center gap-3">
        <div className="bg-blue-600 p-2 rounded-xl shadow-lg shadow-blue-100">
          <Package className="text-white" size={22} />
        </div>
        <div className="flex flex-col">
          <span className="text-lg font-black text-slate-800 leading-none tracking-tighter">
            FARMACIA
          </span>
          <span className="text-[10px] font-bold text-blue-500 uppercase tracking-widest">
            San Joaquin 1
          </span>
        </div>
      </div>

      {/* LINKS DE NAVEGACIÓN */}
      <div className="flex gap-1 bg-gray-50 p-1 rounded-xl border border-gray-100">
        {navItems
          .filter((item) => permisos.includes(item.permiso))
          .map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                isActive
                  ? 'bg-white text-blue-600 shadow-sm border border-gray-100'
                  : 'text-gray-500 hover:text-blue-500 hover:bg-white/50'
              }`}
            >
              <span className={isActive ? 'text-blue-600' : 'text-gray-400'}>
                {item.icon}
              </span>
              {item.name}
            </Link>
          );
        })}
      </div>

      {/* PERFIL DE USUARIO */}
      <div className="flex items-center gap-3 border-l pl-6 ml-4">
        <div className="text-right hidden md:block">
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter">Soporte Técnico</p>
          <p className="text-sm font-bold text-slate-700">Admin Developer</p>
        </div>
        <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-blue-700 rounded-xl flex items-center justify-center font-black text-white shadow-md">
          SJ
        </div>

        <button
          type="button"
          onClick={() => {
            logout();
            navigate('/', { replace: true });
          }}
          className="ml-3 inline-flex items-center gap-2 text-xs font-bold text-red-600 hover:text-red-700 border border-red-200 hover:bg-red-50 px-3 py-2 rounded-lg"
        >
          <LogOut size={14} />
          Salir
        </button>
      </div>
    </nav>
  );
};

export default Navbar;