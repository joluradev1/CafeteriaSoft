import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Menu,
  Search,
  LogOut,
  Calendar,
  User,
  ShieldCheck,
  Building2,
  ChevronDown,
  TrendingUp
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useCurrency } from '../context/CurrencyContext';
import { useEmpresa } from '../context/EmpresaContext';
import { ModalHistorialTasas } from './ModalHistorialTasas';

interface HeaderProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

export const Header: React.FC<HeaderProps> = ({
  collapsed,
  setCollapsed,
  mobileOpen,
  setMobileOpen
}) => {
  const navigate = useNavigate();
  const { auth, logout } = useAuth();
  const { empresa } = useEmpresa();
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const esAdmin = (auth?.roles || []).includes('ADMIN') || (auth?.permisos || []).includes('ADMIN_CONFIG');
  const nombreUsuario = auth?.usuario?.usuario ? auth.usuario.usuario.toUpperCase() : 'USUARIO';
  const rolTexto = esAdmin ? 'Administrador' : 'Cajero';

  const { tasaVES, isMonedaActiva } = useCurrency();
  const [historialTasasOpen, setHistorialTasasOpen] = useState(false);

  const formattedDate = new Date().toLocaleDateString('es-CO', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });

  return (
    <>
    <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between shadow-xs">
      {/* LEFT SIDE: TOGGLE & SEARCH */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (window.innerWidth < 1024) {
              setMobileOpen(!mobileOpen);
            } else {
              setCollapsed(!collapsed);
            }
          }}
          className="p-2 rounded-xl text-slate-500 hover:text-slate-700 hover:bg-slate-100 transition-colors"
          title="Alternar Menú"
        >
          <Menu size={20} />
        </button>

        {/* SEARCH INPUT */}
        <div className="hidden sm:flex items-center gap-2 bg-slate-100/80 border border-slate-200 rounded-xl px-3.5 py-1.5 w-60 md:w-72 focus-within:ring-2 focus-within:ring-indigo-500/20 focus-within:border-indigo-500 transition-all">
          <Search size={16} className="text-slate-400 shrink-0" />
          <input
            type="text"
            placeholder="Buscar..."
            className="bg-transparent border-none outline-none text-xs text-slate-700 w-full placeholder:text-slate-400 font-medium"
          />
        </div>

        {/* TIENDA BADGE */}
        {empresa.nombreTienda && (
          <div className="hidden lg:flex items-center gap-1.5 px-3 py-1 bg-slate-100/80 border border-slate-200/80 rounded-xl text-slate-700">
            <Building2 size={14} className="text-indigo-600 shrink-0" />
            <span className="text-xs font-bold truncate max-w-[170px]" title={empresa.nombreTienda}>
              {empresa.nombreTienda}
            </span>
          </div>
        )}
      </div>

      {/* RIGHT SIDE: DATE & USER PROFILE */}
      <div className="flex items-center gap-2.5 lg:gap-3.5">
        {/* TASA DE CAMBIO PILL */}
        {isMonedaActiva('VES') && (
          <button
            type="button"
            onClick={() => setHistorialTasasOpen(true)}
            className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 md:px-3 py-1.5 rounded-xl border border-emerald-200/80 transition-all cursor-pointer shadow-xs hover:shadow-sm"
            title="Haga clic para ver el historial y ajustar la tasa de cambio"
          >
            <TrendingUp size={14} className="text-emerald-600 shrink-0" />
            <span className="font-mono">1 USD = Bs. {tasaVES}</span>
          </button>
        )}

        {/* DATE PILL */}
        <div className="hidden md:flex items-center gap-2 bg-slate-100/70 text-slate-600 text-xs font-semibold px-3 py-1.5 rounded-xl border border-slate-200/60">
          <Calendar size={15} className="text-indigo-500" />
          <span className="capitalize">{formattedDate}</span>
        </div>

        {/* STORE IDENTITY BADGE */}
        <div className="hidden xl:flex items-center gap-2 bg-indigo-50 text-indigo-700 text-xs font-bold px-3 py-1.5 rounded-xl border border-indigo-100">
          <Building2 size={15} className="text-indigo-600" />
          <span>Sede Principal</span>
        </div>

        {/* USER PROFILE DROPDOWN */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setUserDropdownOpen(!userDropdownOpen)}
            className="flex items-center gap-2.5 p-1.5 rounded-xl hover:bg-slate-100 transition-colors"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 text-white font-black text-xs flex items-center justify-center shadow-sm uppercase">
              {nombreUsuario.slice(0, 2)}
            </div>

            <div className="hidden md:flex flex-col text-left">
              <span className="text-xs font-bold text-slate-800 leading-tight">
                {nombreUsuario}
              </span>
              <span className="text-[10px] font-semibold text-slate-400">
                {rolTexto}
              </span>
            </div>

            <ChevronDown size={14} className="text-slate-400 hidden md:block" />
          </button>

          {/* DROPDOWN MENU */}
          {userDropdownOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setUserDropdownOpen(false)}
              />

              <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 py-2 animate-in fade-in slide-in-from-top-2 duration-150">
                <div className="px-4 py-2 border-b border-slate-100">
                  <p className="text-xs font-bold text-slate-800">{nombreUsuario}</p>
                  <p className="text-[10px] text-slate-400 font-medium">Perfil: {rolTexto}</p>
                </div>

                <div className="py-1">
                  <div className="px-4 py-1.5 text-xs text-slate-600 flex items-center gap-2 font-medium">
                    <ShieldCheck size={14} className={esAdmin ? "text-emerald-500" : "text-blue-500"} />
                    <span>{esAdmin ? 'Acceso Administrador' : 'Acceso Cajero (Cotizaciones)'}</span>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-1 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      navigate('/', { replace: true });
                    }}
                    className="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors"
                  >
                    <LogOut size={14} />
                    Cerrar Sesión
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
    <ModalHistorialTasas
      isOpen={historialTasasOpen}
      onClose={() => setHistorialTasasOpen(false)}
    />
    </>
  );
};

export default Header;
