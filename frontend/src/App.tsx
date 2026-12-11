import React from 'react';
import { HashRouter as Router, Navigate, Routes, Route } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import DashboardPage from './pages/DashboardPage';
import ProveedoresPage from './pages/ProveedoresPage';
import { InventarioPage } from './pages/InventarioPage';
import { TomaInventarioPage } from './pages/TomaInventarioPage';
import { EtiquetasPage } from './pages/EtiquetasPage';
import { VentasPage } from './pages/VentasPage';
import ComprasPage from './pages/ComprasPage';
import { RentabilidadPage } from './pages/RentabilidadPage';
import ReporteVentasDiariasPage from './pages/ReporteVentasDiariasPage';
import ReporteArticulosEnCeroPage from './pages/ReporteArticulosEnCeroPage';
import CuadreCajaPage from './pages/CuadreCajaPage';
import HistorialFacturasPage from './pages/HistorialFacturasPage';
import RecetasProduccionPage from './pages/RecetasProduccionPage';
import MermasPage from './pages/MermasPage';
import LoginPage from './pages/LoginPage';
import ConfiguracionPage from './pages/ConfiguracionPage';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { CurrencyProvider } from './context/CurrencyContext';
import { EmpresaProvider } from './context/EmpresaContext';
import { CustomDialogProvider } from './context/CustomDialogContext';
import { RequirePermission } from './auth/RequirePermission';

function HomeRedirect() {
  const { auth } = useAuth();
  const permisos = auth?.permisos || [];
  const roles = (auth?.roles || []).map((r: string) => String(r).toUpperCase());
  const esAdmin = roles.includes('MASTER') || roles.includes('ADMIN') || permisos.includes('ADMIN_CONFIG');

  // Administradores y usuarios con acceso al Dashboard entran directamente al Dashboard
  if (esAdmin || permisos.includes('DASHBOARD')) return <Navigate to="/dashboard" replace />;

  // Cajeros dedicados o personal operativo específico
  if (permisos.includes('VENTAS')) return <Navigate to="/ventas" replace />;
  if (permisos.includes('REPORTE_CUADRE_CAJA')) return <Navigate to="/reportes/cuadre-caja" replace />;
  if (permisos.includes('INVENTARIO')) return <Navigate to="/inventario" replace />;
  if (permisos.includes('COMPRAS')) return <Navigate to="/compras" replace />;
  if (permisos.includes('PROVEEDORES')) return <Navigate to="/proveedores" replace />;
  if (permisos.includes('RENTABILIDAD')) return <Navigate to="/rentabilidad" replace />;

  return <Navigate to="/dashboard" replace />;
}

function AppRoutes() {
  const { auth, loading } = useAuth();
  if (loading) return (
    <div className="min-h-screen bg-[#151529] flex items-center justify-center text-white font-bold text-sm">
      <div className="flex items-center gap-3">
        <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <span>Cargando sistema Cafeteria Soft...</span>
      </div>
    </div>
  );
  if (!auth) return <LoginPage />;

  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<HomeRedirect />} />
        <Route
          path="/dashboard"
          element={
            <RequirePermission code="DASHBOARD">
              <DashboardPage />
            </RequirePermission>
          }
        />
        <Route
          path="/proveedores"
          element={
            <RequirePermission code="PROVEEDORES">
              <ProveedoresPage />
            </RequirePermission>
          }
        />
        <Route
          path="/inventario"
          element={
            <RequirePermission code="INVENTARIO">
              <InventarioPage />
            </RequirePermission>
          }
        />
        <Route
          path="/toma-inventario"
          element={
            <RequirePermission code={["INVENTARIO", "ADMIN_CONFIG"]}>
              <TomaInventarioPage />
            </RequirePermission>
          }
        />
        <Route
          path="/recetas"
          element={
            <RequirePermission code={["INVENTARIO", "COMPRAS"]}>
              <RecetasProduccionPage />
            </RequirePermission>
          }
        />
        <Route
          path="/mermas"
          element={
            <RequirePermission code={["INVENTARIO", "COMPRAS"]}>
              <MermasPage />
            </RequirePermission>
          }
        />
        <Route
          path="/etiquetas"
          element={
            <RequirePermission code="INVENTARIO">
              <EtiquetasPage />
            </RequirePermission>
          }
        />
        <Route
          path="/compras"
          element={
            <RequirePermission code="COMPRAS">
              <ComprasPage />
            </RequirePermission>
          }
        />
        <Route
          path="/ventas"
          element={
            <RequirePermission code="VENTAS">
              <VentasPage />
            </RequirePermission>
          }
        />
        <Route
          path="/historial"
          element={
            <RequirePermission code="HISTORIAL_FACTURAS">
              <HistorialFacturasPage />
            </RequirePermission>
          }
        />
        <Route
          path="/rentabilidad"
          element={
            <RequirePermission code="RENTABILIDAD">
              <RentabilidadPage />
            </RequirePermission>
          }
        />
        <Route
          path="/reportes/ventas-diarias"
          element={
            <RequirePermission code="REPORTE_VENTAS_DIARIAS">
              <ReporteVentasDiariasPage />
            </RequirePermission>
          }
        />
        <Route
          path="/reportes/articulos-en-cero"
          element={
            <RequirePermission code={["INVENTARIO", "COMPRAS", "REPORTE_VENTAS_DIARIAS"]}>
              <ReporteArticulosEnCeroPage />
            </RequirePermission>
          }
        />
        <Route
          path="/reportes/cuadre-caja"
          element={
            <RequirePermission code="REPORTE_CUADRE_CAJA">
              <CuadreCajaPage />
            </RequirePermission>
          }
        />
        <Route
          path="/config"
          element={
            <RequirePermission code="ADMIN_CONFIG">
              <ConfiguracionPage />
            </RequirePermission>
          }
        />
        <Route path="*" element={<HomeRedirect />} />
      </Routes>
    </AppLayout>
  );
}

function App() {
  return (
    <CustomDialogProvider>
      <AuthProvider>
        <EmpresaProvider>
          <CurrencyProvider>
            <Router>
              <AppRoutes />
            </Router>
          </CurrencyProvider>
        </EmpresaProvider>
      </AuthProvider>
    </CustomDialogProvider>
  );
}

export default App;