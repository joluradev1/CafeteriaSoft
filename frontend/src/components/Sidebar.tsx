import React from 'react';
import { Link, useLocation } from 'react-router-dom';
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
  Archive,
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Tag,
  PackageX,
  Coffee,
  ChefHat,
  AlertOctagon,
  ClipboardCheck
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useEmpresa } from '../context/EmpresaContext';
import { APP_VERSION } from '../version';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
}

interface NavItem {
  name: string;
  path: string;
  permiso: string | string[];
  icon: React.ReactNode;
  badge?: string;
  badgeColor?: string;
}

interface NavCategory {
  title: string;
  items: NavItem[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  setCollapsed,
  mobileOpen,
  setMobileOpen
}) => {
  const location = useLocation();
  const { auth } = useAuth();
  const { empresa } = useEmpresa();
  const permisos = auth?.permisos || [];
  const roles = (auth?.roles || []).map((r: string) => String(r).toUpperCase());
  const esMaster = roles.includes('MASTER');

  const categories: NavCategory[] = [
    {
      title: 'MENÚ PRINCIPAL',
      items: [
        {
          name: 'Dashboard',
          path: '/dashboard',
          permiso: 'DASHBOARD',
          icon: <LayoutDashboard size={19} />,
          badge: 'Live',
          badgeColor: 'bg-emerald-500/20 text-emerald-400'
        }
      ]
    },
    {
      title: 'OPERACIONES',
      items: [
        {
          name: 'Cotizaciones',
          path: '/ventas',
          permiso: 'VENTAS',
          icon: <ShoppingCart size={19} />
        },
        {
          name: 'Historial Facturas',
          path: '/historial',
          permiso: 'HISTORIAL_FACTURAS',
          icon: <Archive size={19} />
        },
        {
          name: 'Inventario',
          path: '/inventario',
          permiso: 'INVENTARIO',
          icon: <Box size={19} />
        },
        {
          name: 'Toma de Inventario',
          path: '/toma-inventario',
          permiso: ['INVENTARIO', 'ADMIN_CONFIG'],
          icon: <ClipboardCheck size={19} />
        },
        {
          name: 'Recetas y Producción',
          path: '/recetas',
          permiso: ['INVENTARIO', 'COMPRAS'],
          icon: <ChefHat size={19} />,
          badge: 'Café',
          badgeColor: 'bg-amber-500/20 text-amber-300'
        },
        {
          name: 'Control de Mermas',
          path: '/mermas',
          permiso: ['INVENTARIO', 'COMPRAS'],
          icon: <AlertOctagon size={19} />
        },
        {
          name: 'Compras',
          path: '/compras',
          permiso: 'COMPRAS',
          icon: <Truck size={19} />
        },
        {
          name: 'Proveedores',
          path: '/proveedores',
          permiso: 'PROVEEDORES',
          icon: <Users size={19} />
        },
        {
          name: 'Etiquetas de Precios',
          path: '/etiquetas',
          permiso: 'INVENTARIO',
          icon: <Tag size={19} />
        }
      ]
    },
    {
      title: 'REPORTES',
      items: [
        {
          name: 'Rentabilidad',
          path: '/rentabilidad',
          permiso: 'RENTABILIDAD',
          icon: <TrendingUp size={19} />
        },
        {
          name: 'Ventas Diarias',
          path: '/reportes/ventas-diarias',
          permiso: 'REPORTE_VENTAS_DIARIAS',
          icon: <FileBarChart size={19} />
        },
        {
          name: 'Artículos en Cero',
          path: '/reportes/articulos-en-cero',
          permiso: ['INVENTARIO', 'COMPRAS', 'REPORTE_VENTAS_DIARIAS'],
          icon: <PackageX size={19} />
        },
        {
          name: 'Cuadre de Caja',
          path: '/reportes/cuadre-caja',
          permiso: 'REPORTE_CUADRE_CAJA',
          icon: <Wallet size={19} />
        }
      ]
    },
    {
      title: 'SISTEMA',
      items: [
        {
          name: 'Configuración',
          path: '/config',
          permiso: 'ADMIN_CONFIG',
          icon: <Settings size={19} />
        }
      ]
    }
  ];

  return (
    <>
      {/* Mobile backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 left-0 bottom-0 z-50 bg-[#151529] border-r border-[#1e1e38] text-slate-300 transition-all duration-300 flex flex-col justify-between ${collapsed ? 'w-20' : 'w-64'
          } ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
      >
        {/* TOP BRAND HEADER */}
        <div>
          <div className="h-16 flex items-center justify-between px-4 border-b border-[#20203e]">
            <Link to="/dashboard" className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 flex items-center justify-center text-white shadow-lg shadow-amber-500/20 shrink-0">
                <Coffee size={22} className="stroke-[2.5]" />
              </div>
              {!collapsed && (
                <div className="flex flex-col whitespace-nowrap overflow-hidden max-w-[140px]">
                  <span className="text-sm font-black text-white tracking-wide truncate" title={empresa.nombreTienda}>
                    {empresa.nombreTienda || 'Cafeteria Soft'}
                  </span>
                  <span className="text-[10px] font-semibold text-amber-400 tracking-wider uppercase truncate" title={empresa.sloganTienda}>
                    {empresa.sloganTienda || 'Café, Helados & Dulces'}
                  </span>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden lg:flex w-7 h-7 rounded-lg bg-[#20203e] hover:bg-[#2c2c54] text-slate-400 hover:text-white items-center justify-center transition-colors"
              title={collapsed ? 'Expandir menú' : 'Colapsar menú'}
            >
              {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
          </div>

          {/* NAVIGATION LINKS */}
          <div className="py-4 px-3 overflow-y-auto max-h-[calc(100vh-130px)] space-y-6">
            {categories.map((cat, idx) => {
              const visibleItems = cat.items.filter((item) => {
                if (esMaster) return true;
                if (Array.isArray(item.permiso)) {
                  return item.permiso.some((p) => permisos.includes(p));
                }
                return permisos.includes(item.permiso);
              });
              if (visibleItems.length === 0) return null;

              return (
                <div key={idx}>
                  {!collapsed && (
                    <div className="px-3 mb-2 text-[10px] font-bold text-slate-400 tracking-widest uppercase">
                      {cat.title}
                    </div>
                  )}

                  <div className="space-y-1">
                    {visibleItems.map((item) => {
                      const isActive = location.pathname === item.path;
                      return (
                        <Link
                          key={item.path}
                          to={item.path}
                          onClick={() => setMobileOpen(false)}
                          className={`group relative flex items-center gap-3.5 px-3 py-2.5 rounded-xl font-medium text-xs transition-all duration-200 ${isActive
                              ? 'bg-[#29294e] text-white font-semibold shadow-md shadow-indigo-900/20'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-[#1c1c38]'
                            } ${collapsed ? 'justify-center px-0' : ''}`}
                          title={collapsed ? item.name : undefined}
                        >
                          {/* Active Indicator Bar */}
                          {isActive && (
                            <span className="absolute left-0 top-2 bottom-2 w-1 bg-indigo-500 rounded-r-full" />
                          )}

                          <span
                            className={`shrink-0 transition-transform duration-200 group-hover:scale-110 ${isActive ? 'text-indigo-400' : 'text-slate-400'
                              }`}
                          >
                            {item.icon}
                          </span>

                          {!collapsed && (
                            <span className="truncate flex-1">{item.name}</span>
                          )}

                          {!collapsed && item.badge && (
                            <span
                              className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full ${item.badgeColor}`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* BOTTOM USER FOOTER */}
        {!collapsed && (
          <div className="p-3 m-3 rounded-2xl bg-[#1c1c38] border border-[#27274c] flex items-center justify-between">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-amber-600 to-orange-600 flex items-center justify-center font-black text-white text-xs shadow-sm shrink-0">
                {(empresa.nombreTienda || 'CS').trim().substring(0, 2).toUpperCase()}
              </div>
              <div className="truncate">
                <p className="text-xs font-bold text-white truncate" title={empresa.nombreTienda}>
                  {empresa.nombreTienda || 'Cafeteria Soft'}
                </p>
                <p className="text-[10px] text-slate-400 font-medium truncate" title={empresa.sloganTienda || 'Café, Heladería & Dulces'}>
                  {empresa.sloganTienda || 'Café, Heladería & Dulces'}
                </p>
              </div>
            </div>
            <span
              className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-400/20 shrink-0"
              title={`Versión del sistema: v${APP_VERSION}`}
            >
              v{APP_VERSION}
            </span>
          </div>
        )}
      </aside>
    </>
  );
};

export default Sidebar;
