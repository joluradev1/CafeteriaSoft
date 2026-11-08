import React, { useEffect, useMemo, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  Settings, ChevronRight, Coins, Save, CheckCircle2, AlertCircle, RefreshCw,
  History, Globe, Printer, Building2, Store, Phone, MapPin, FileText,
  Lock, Unlock, KeyRound, Eye, EyeOff, ShieldCheck, ShieldAlert, X,
  Mail, MessageSquare, Send, Bell, Smartphone, Edit2, Database, Server, HardDrive
} from 'lucide-react';
import api from '../api';
import { useCurrency, type MonedaTipo } from '../context/CurrencyContext';
import { useEmpresa } from '../context/EmpresaContext';
import { sincronizarBCVConRespaldo } from '../services/bcvClientService';
import { ModalHistorialTasas } from '../components/ModalHistorialTasas';
import { NumericInput } from '../components/NumericInput';
import { useReactToPrint } from 'react-to-print';
import { TicketVenta, type FormatoTicket } from '../components/TicketVenta';

type RolOpt = { id: number; nombre: string };
type UsuarioRow = { Id: number; Usuario: string; Activo: boolean; Roles?: string; RolesIds?: string };

export default function ConfiguracionPage() {
  const { reloadCurrencyConfig, formatoTicket, guardarFormatoTicket, monedaTicket, guardarMonedaTicket } = useCurrency();
  const { empresa, actualizarEmpresa, verificarClaveDev } = useEmpresa();

  const [cargando, setCargando] = useState(true);
  const [roles, setRoles] = useState<RolOpt[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioRow[]>([]);

  // Estado para Configuración de Empresa / Tienda
  const [empresaForm, setEmpresaForm] = useState({
    nombreTienda: '',
    sloganTienda: '',
    rifTienda: '',
    direccionTienda: '',
    telefonoTienda: '',
    mensajeTicket: '',
  });
  const [guardandoEmpresa, setGuardandoEmpresa] = useState(false);
  const [mensajeEmpresa, setMensajeEmpresa] = useState<string | null>(null);
  const [errorEmpresa, setErrorEmpresa] = useState<string | null>(null);

  // Estado para Protección y Clave de Desarrollador
  const [desbloqueadoDev, setDesbloqueadoDev] = useState<boolean>(false);
  const [modalDevOpen, setModalDevOpen] = useState<boolean>(false);
  const [claveDevInput, setClaveDevInput] = useState<string>('');
  const [claveDevActiva, setClaveDevActiva] = useState<string>('');
  const [mostrarClaveDev, setMostrarClaveDev] = useState<boolean>(false);
  const [verificandoDev, setVerificandoDev] = useState<boolean>(false);
  const [errorModalDev, setErrorModalDev] = useState<string | null>(null);

  const handleAbrirModalDev = () => {
    setClaveDevInput('');
    setErrorModalDev(null);
    setMostrarClaveDev(false);
    setModalDevOpen(true);
  };

  const handleVerificarClaveDev = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!claveDevInput.trim()) {
      setErrorModalDev('Ingresa la clave de desarrollador.');
      return;
    }
    setVerificandoDev(true);
    setErrorModalDev(null);
    const res = await verificarClaveDev(claveDevInput.trim());
    setVerificandoDev(false);
    if (res.success) {
      setClaveDevActiva(claveDevInput.trim());
      setDesbloqueadoDev(true);
      setModalDevOpen(false);
      setClaveDevInput('');
      setMensajeEmpresa('Módulo de personalización desbloqueado para edición.');
      setTimeout(() => setMensajeEmpresa(null), 4000);
    } else {
      setErrorModalDev(res.mensaje || 'Clave de desarrollador incorrecta.');
    }
  };

  const handleBloquearDev = () => {
    setDesbloqueadoDev(false);
    setClaveDevActiva('');
  };

  // Estado para Conexión a Base de Datos (SQL Server)
  const [dbHost, setDbHost] = useState('127.0.0.1');
  const [dbPort, setDbPort] = useState('1433');
  const [dbUsername, setDbUsername] = useState('dashboard');
  const [dbPassword, setDbPassword] = useState('');
  const [dbName, setDbName] = useState('');
  const [dbMostrarPassword, setDbMostrarPassword] = useState(false);
  const [dbConectado, setDbConectado] = useState<boolean | null>(null);
  const [probandoDb, setProbandoDb] = useState(false);
  const [guardandoDb, setGuardandoDb] = useState(false);
  const [resultadoPruebaDb, setResultadoPruebaDb] = useState<{ success: boolean; mensaje: string } | null>(null);
  const [mensajeDb, setMensajeDb] = useState<string | null>(null);
  const [errorDb, setErrorDb] = useState<string | null>(null);
  const [basesDisponiblesDb, setBasesDisponiblesDb] = useState<string[]>([]);

  const cargarDbConfig = async () => {
    try {
      const res = await api.get('/config/db');
      if (res.data) {
        setDbHost(res.data.host || '127.0.0.1');
        setDbPort(String(res.data.port || 1433));
        setDbUsername(res.data.username || 'dashboard');
        setDbName(res.data.database || '');
        setDbConectado(!!res.data.isConnected);
      }
    } catch (e) {
      console.warn('Error al cargar config de BD:', e);
    }
  };

  const handleProbarConexionDb = async () => {
    setProbandoDb(true);
    setResultadoPruebaDb(null);
    setErrorDb(null);
    try {
      const res = await api.post('/config/db/probar', {
        host: dbHost.trim(),
        port: Number(dbPort) || 1433,
        username: dbUsername.trim(),
        password: dbPassword,
        database: dbName.trim(),
      });
      setResultadoPruebaDb(res.data);
      if (res.data.databases && Array.isArray(res.data.databases) && res.data.databases.length > 0) {
        setBasesDisponiblesDb(res.data.databases);
      }
    } catch (err: any) {
      setResultadoPruebaDb({
        success: false,
        mensaje: err.response?.data?.mensaje || err.message || 'Error al conectar con SQL Server',
      });
    } finally {
      setProbandoDb(false);
    }
  };

  const handleGuardarDbConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!desbloqueadoDev) {
      handleAbrirModalDev();
      return;
    }
    if (!dbName.trim()) {
      setErrorDb('El nombre de la base de datos es obligatorio.');
      return;
    }

    setGuardandoDb(true);
    setErrorDb(null);
    setMensajeDb(null);

    try {
      const res = await api.post('/config/db/guardar', {
        host: dbHost.trim(),
        port: Number(dbPort) || 1433,
        username: dbUsername.trim(),
        password: dbPassword,
        database: dbName.trim(),
        claveDev: claveDevActiva,
      }, {
        headers: claveDevActiva ? { 'x-dev-key': claveDevActiva } : {}
      });

      if (res.data.success) {
        setMensajeDb(res.data.mensaje || 'Conexión a la base de datos guardada y reconectada con éxito.');
        setDbConectado(true);
        setTimeout(() => setMensajeDb(null), 5000);
      } else {
        setErrorDb(res.data.mensaje || 'Error al guardar conexión.');
      }
    } catch (err: any) {
      setErrorDb(err.response?.data?.mensaje || err.message || 'Error al guardar configuración de base de datos.');
    } finally {
      setGuardandoDb(false);
    }
  };

  useEffect(() => {
    if (empresa) {
      setEmpresaForm({
        nombreTienda: empresa.nombreTienda || '',
        sloganTienda: empresa.sloganTienda || '',
        rifTienda: empresa.rifTienda || '',
        direccionTienda: empresa.direccionTienda || '',
        telefonoTienda: empresa.telefonoTienda || '',
        mensajeTicket: empresa.mensajeTicket || '',
      });
    }
  }, [empresa]);

  const handleGuardarEmpresa = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!desbloqueadoDev) {
      setErrorEmpresa('Debe desbloquear el módulo con la clave de desarrollador para guardar.');
      return;
    }
    setGuardandoEmpresa(true);
    setMensajeEmpresa(null);
    setErrorEmpresa(null);
    const res = await actualizarEmpresa(empresaForm, claveDevActiva);
    setGuardandoEmpresa(false);
    if (res.success) {
      setMensajeEmpresa(res.mensaje || 'Datos de la empresa guardados correctamente.');
      setTimeout(() => setMensajeEmpresa(null), 4000);
    } else {
      setErrorEmpresa(res.error || 'Error al guardar los datos de la empresa.');
    }
  };

  const hoy = new Date().toISOString().slice(0, 10);

  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [rolId, setRolId] = useState<number | ''>('');
  const [error, setError] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Estado para Edición de Usuario y Cambio de Clave
  const [usuarioEditando, setUsuarioEditando] = useState<UsuarioRow | null>(null);
  const [editNombre, setEditNombre] = useState<string>('');
  const [editRolId, setEditRolId] = useState<number | ''>('');
  const [editActivo, setEditActivo] = useState<boolean>(true);
  const [editPassword, setEditPassword] = useState<string>('');
  const [mostrarEditPassword, setMostrarEditPassword] = useState<boolean>(false);
  const [guardandoEditUsuario, setGuardandoEditUsuario] = useState<boolean>(false);
  const [mensajeEditUsuario, setMensajeEditUsuario] = useState<string | null>(null);
  const [errorEditUsuario, setErrorEditUsuario] = useState<string | null>(null);

  // Estado para Configuración de Monedas
  const [monedasActivasForm, setMonedasActivasForm] = useState<MonedaTipo[]>(['USD', 'VES']);
  const [monedaDefectoForm, setMonedaDefectoForm] = useState<MonedaTipo>('USD');
  const [tasaCOPForm, setTasaCOPForm] = useState<number>(4000);
  const [tasaVESForm, setTasaVESForm] = useState<number>(820);
  const [tasaBRLForm, setTasaBRLForm] = useState<number>(5.5);
  const [autoActualizarBCVForm, setAutoActualizarBCVForm] = useState<boolean>(true);
  const [sincronizandoBCV, setSincronizandoBCV] = useState<boolean>(false);
  const [bcvInfo, setBcvInfo] = useState<{ ultimaTasa?: number; fecha?: string } | null>(null);
  const [historialTasasOpen, setHistorialTasasOpen] = useState<boolean>(false);
  const [recalcularPrecios, setRecalcularPrecios] = useState<boolean>(false);
  const [guardandoMonedas, setGuardandoMonedas] = useState<boolean>(false);
  const [mensajeMonedas, setMensajeMonedas] = useState<string | null>(null);
  const [errorMonedas, setErrorMonedas] = useState<string | null>(null);

  // Estado para Formato de Impresión (80mm / 58mm) y Moneda de Factura
  const [formatoImpresionForm, setFormatoImpresionForm] = useState<FormatoTicket>(formatoTicket || '80mm');
  const [monedaTicketForm, setMonedaTicketForm] = useState<'AUTO' | MonedaTipo>(monedaTicket || 'AUTO');
  const [guardandoImpresion, setGuardandoImpresion] = useState<boolean>(false);
  const [mensajeImpresion, setMensajeImpresion] = useState<string | null>(null);

  const testTicketRef = useRef<HTMLDivElement>(null);
  const handlePrintTest = useReactToPrint({
    contentRef: testTicketRef,
    documentTitle: `Ticket_Prueba_${formatoImpresionForm}`,
    preserveAfterPrint: false,
  });

  // Estado para Notificaciones de Cierre de Caja a Gerencia
  const [notifForm, setNotifForm] = useState({
    activo: true,
    gerenteEmail: '',
    gerenteWhatsapp: '',
    smtpHost: '',
    smtpPort: '587',
    smtpUser: '',
    smtpPass: '',
    smtpSecure: false,
    smtpFromName: 'VentasSoft Notificaciones',
    whatsappApiUrl: '',
    whatsappApiToken: '',
  });
  const [mostrarSmtpPass, setMostrarSmtpPass] = useState(false);
  const [mostrarWaToken, setMostrarWaToken] = useState(false);
  const [guardandoNotif, setGuardandoNotif] = useState(false);
  const [mensajeNotif, setMensajeNotif] = useState<string | null>(null);
  const [errorNotif, setErrorNotif] = useState<string | null>(null);

  const [probandoEmail, setProbandoEmail] = useState(false);
  const [resPruebaEmail, setResPruebaEmail] = useState<{ exito: boolean; mensaje: string } | null>(null);

  const [probandoWhatsApp, setProbandoWhatsApp] = useState(false);
  const [resPruebaWhatsApp, setResPruebaWhatsApp] = useState<{ exito: boolean; mensaje: string } | null>(null);

  const cargarNotificaciones = async () => {
    try {
      const res = await api.get('/config/notificaciones');
      if (res.data) {
        setNotifForm({
          activo: res.data.activo ?? true,
          gerenteEmail: res.data.gerenteEmail || '',
          gerenteWhatsapp: res.data.gerenteWhatsapp || '',
          smtpHost: res.data.smtpHost || '',
          smtpPort: res.data.smtpPort ? String(res.data.smtpPort) : '587',
          smtpUser: res.data.smtpUser || '',
          smtpPass: res.data.smtpPass || '',
          smtpSecure: !!res.data.smtpSecure,
          smtpFromName: res.data.smtpFromName || 'VentasSoft Notificaciones',
          whatsappApiUrl: res.data.whatsappApiUrl || '',
          whatsappApiToken: res.data.whatsappApiToken || '',
        });
      }
    } catch (e: any) {
      console.error('Error al cargar configuración de notificaciones:', e);
    }
  };

  const handleGuardarNotificaciones = async (e: React.FormEvent) => {
    e.preventDefault();
    setGuardandoNotif(true);
    setErrorNotif(null);
    setMensajeNotif(null);
    try {
      const res = await api.put('/config/notificaciones', notifForm);
      setMensajeNotif(res.data?.mensaje || 'Configuración de notificaciones guardada con éxito.');
      setTimeout(() => setMensajeNotif(null), 5000);
    } catch (e: any) {
      setErrorNotif(e.response?.data?.mensaje || 'Error al guardar la configuración de notificaciones.');
    } finally {
      setGuardandoNotif(false);
    }
  };

  const handleProbarEmail = async () => {
    setProbandoEmail(true);
    setResPruebaEmail(null);
    try {
      const res = await api.post('/config/notificaciones/probar-email', notifForm);
      setResPruebaEmail({ exito: true, mensaje: res.data?.mensaje || '¡Correo de prueba enviado con éxito!' });
    } catch (e: any) {
      setResPruebaEmail({ exito: false, mensaje: e.response?.data?.mensaje || 'Fallo al enviar correo de prueba. Verifica las credenciales SMTP.' });
    } finally {
      setProbandoEmail(false);
    }
  };

  const handleProbarWhatsApp = async () => {
    setProbandoWhatsApp(true);
    setResPruebaWhatsApp(null);
    try {
      const res = await api.post('/config/notificaciones/probar-whatsapp', notifForm);
      setResPruebaWhatsApp({ exito: true, mensaje: res.data?.mensaje || '¡WhatsApp de prueba enviado con éxito!' });
    } catch (e: any) {
      setResPruebaWhatsApp({ exito: false, mensaje: e.response?.data?.mensaje || 'Fallo al enviar WhatsApp de prueba. Verifica la URL y Token de la API.' });
    } finally {
      setProbandoWhatsApp(false);
    }
  };

  useEffect(() => {
    if (formatoTicket) {
      setFormatoImpresionForm(formatoTicket);
    }
  }, [formatoTicket]);

  useEffect(() => {
    if (monedaTicket) {
      setMonedaTicketForm(monedaTicket);
    }
  }, [monedaTicket]);

  const canCreate = useMemo(() => !!usuario && !!password && rolId !== '', [usuario, password, rolId]);

  const toggleMoneda = (moneda: MonedaTipo) => {
    if (monedasActivasForm.includes(moneda)) {
      if (monedasActivasForm.length <= 1) {
        alert('Debe haber al menos una moneda activa en el sistema.');
        return;
      }
      const nuevas = monedasActivasForm.filter((m) => m !== moneda);
      setMonedasActivasForm(nuevas);
      if (monedaDefectoForm === moneda) {
        setMonedaDefectoForm(nuevas[0]);
      }
    } else {
      setMonedasActivasForm([...monedasActivasForm, moneda]);
    }
  };

  const cargarMonedas = async () => {
    try {
      const res = await api.get('/config/monedas');
      if (res.data) {
        if (res.data.monedasActivas && Array.isArray(res.data.monedasActivas) && res.data.monedasActivas.length > 0) {
          setMonedasActivasForm(res.data.monedasActivas);
        }
        setMonedaDefectoForm(res.data.monedaDefecto || 'USD');
        if (res.data.monedaTicket) {
          setMonedaTicketForm(res.data.monedaTicket);
        }
        setTasaCOPForm(Number(res.data.tasaCOP) || 4000);
        setTasaVESForm(Number(res.data.tasaVES) || 820);
        setTasaBRLForm(Number(res.data.tasaBRL) || 5.5);
        if (res.data.autoActualizarBCV !== undefined) {
          setAutoActualizarBCVForm(!!res.data.autoActualizarBCV);
        }
        if (res.data.bcvUltimaTasa) {
          setBcvInfo({
            ultimaTasa: Number(res.data.bcvUltimaTasa),
            fecha: res.data.bcvFechaOficial || res.data.bcvUltimaActualizacion,
          });
        }
        if (res.data.formatoImpresion) {
          setFormatoImpresionForm(res.data.formatoImpresion === '58mm' ? '58mm' : '80mm');
        }
      }
    } catch (e) {
      console.error('Error al cargar configuración de monedas', e);
    }
  };

  const guardarImpresion = async () => {
    setGuardandoImpresion(true);
    setMensajeImpresion(null);
    try {
      await Promise.all([
        guardarFormatoTicket(formatoImpresionForm),
        guardarMonedaTicket(monedaTicketForm),
      ]);
      const monedaDesc =
        monedaTicketForm === 'AUTO'
          ? `Automática (${monedaDefectoForm})`
          : monedaTicketForm;
      setMensajeImpresion(`Configuración de impresión guardada con éxito (Formato: ${formatoImpresionForm}, Moneda de Factura: ${monedaDesc}).`);
      setTimeout(() => setMensajeImpresion(null), 4000);
    } catch (err: any) {
      console.error('Error al guardar formato de impresión:', err);
    } finally {
      setGuardandoImpresion(false);
    }
  };

  const ticketPruebaData = useMemo(() => ({
    numeroFactura: 'DEMO-0001',
    fecha: new Date().toISOString(),
    items: [
      { Nombre: 'PRODUCTO DE PRUEBA 1', Cantidad: 2, subtotal: 8.50 },
      { Nombre: 'PRODUCTO DE PRUEBA 2', Cantidad: 1, subtotal: 12.00 },
    ],
    total: 20.50,
    totalUSD: 20.50,
    tasas: {
      COP: tasaCOPForm || 4000,
      VES: tasaVESForm || 820,
      BRL: tasaBRLForm || 5.5,
    },
    pagos: [
      { formaPago: 'EFECTIVO_USD', moneda: 'USD', monto: 25.00, esVuelto: false },
      { formaPago: 'EFECTIVO_USD', moneda: 'USD', monto: 4.50, esVuelto: true },
    ],
    vueltoUSD: 4.50,
    cobrosUSD: 25.00,
    monedasActivas: monedasActivasForm,
    monedaDefecto: monedaDefectoForm,
    monedaTicket: monedaTicketForm,
    clienteNombre: 'CLIENTE DE PRUEBA',
    clienteCedula: 'V-12345678',
    formato: formatoImpresionForm,
  }), [tasaCOPForm, tasaVESForm, tasaBRLForm, monedasActivasForm, monedaDefectoForm, formatoImpresionForm, monedaTicketForm]);

  const sincronizarBCVAhora = async () => {
    setSincronizandoBCV(true);
    setMensajeMonedas(null);
    setErrorMonedas(null);
    try {
      const res = await sincronizarBCVConRespaldo();
      if (res.success && res.tasa) {
        setTasaVESForm(res.tasa);
        setBcvInfo({ ultimaTasa: res.tasa, fecha: res.fecha });
        setMensajeMonedas(res.mensaje);
        await reloadCurrencyConfig();
      } else {
        setErrorMonedas(res.mensaje);
      }
    } catch (err: any) {
      setErrorMonedas(err?.message || 'Error al sincronizar con el BCV');
    } finally {
      setSincronizandoBCV(false);
    }
  };

  const guardarMonedas = async (e: React.FormEvent) => {
    e.preventDefault();
    if (monedasActivasForm.length === 0) {
      setErrorMonedas('Debe seleccionar al menos una moneda activa.');
      return;
    }

    setGuardandoMonedas(true);
    setMensajeMonedas(null);
    setErrorMonedas(null);

    try {
      const res = await api.put('/config/monedas', {
        monedasActivas: monedasActivasForm,
        monedaDefecto: monedaDefectoForm,
        monedaTicket: monedaTicketForm,
        tasaCOP: tasaCOPForm,
        tasaVES: tasaVESForm,
        tasaBRL: tasaBRLForm,
        autoActualizarBCV: autoActualizarBCVForm,
        recalcularPrecios,
      });

      setMensajeMonedas(res.data.mensaje || 'Configuración de monedas guardada correctamente.');
      await reloadCurrencyConfig();
    } catch (err: any) {
      setErrorMonedas(err?.response?.data?.mensaje || err?.message || 'Error al guardar monedas.');
    } finally {
      setGuardandoMonedas(false);
    }
  };

  const cargar = async () => {
    setCargando(true);
    setError(null);
    try {
      const [rolesRes, usuariosRes] = await Promise.allSettled([
        api.get('/config/roles'),
        api.get('/config/usuarios'),
      ]);

      if (rolesRes.status === 'fulfilled') {
        const rolesData = rolesRes.value.data || [];
        setRoles(rolesData);
        if (rolesData.length && rolId === '') {
          setRolId(rolesData[0].id);
        }
      } else {
        console.error('Error cargando roles:', rolesRes.reason);
      }

      if (usuariosRes.status === 'fulfilled') {
        setUsuarios(usuariosRes.value.data || []);
      } else {
        console.error('Error cargando usuarios:', usuariosRes.reason);
      }

      // Desactivar spinner de usuarios inmediatamente para no demorar por otras secciones
      setCargando(false);

      await Promise.allSettled([
        cargarMonedas(),
        cargarNotificaciones(),
        cargarDbConfig(),
      ]);
    } catch (e: any) {
      setError(e?.response?.data?.mensaje || e?.response?.data?.error || e.message || 'Error al cargar configuración');
    } finally {
      setCargando(false);
    }
  };

  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const crear = async (e: React.FormEvent) => {
    e.preventDefault();
    setMensaje(null);
    setError(null);

    try {
      await api.post('/config/usuarios', {
        usuario,
        password,
        rolId,
      });
      setUsuario('');
      setPassword('');
      setMensaje('Usuario creado correctamente.');
      await cargar();
    } catch (err: any) {
      setError(err?.response?.data?.mensaje || err?.response?.data?.error || err.message || 'Error');
    }
  };

  const abrirEditarUsuario = (u: UsuarioRow) => {
    setUsuarioEditando(u);
    setEditNombre(u.Usuario);
    let firstRolId: number | '' = '';
    if (u.RolesIds) {
      const parts = u.RolesIds.split(',').map(Number);
      if (parts.length > 0 && Number.isFinite(parts[0])) firstRolId = parts[0];
    } else if (u.Roles) {
      const match = roles.find((r) => r.nombre.toLowerCase() === (u.Roles || '').toLowerCase());
      if (match) firstRolId = match.id;
    }
    setEditRolId(firstRolId || (roles[0]?.id ?? ''));
    setEditActivo(u.Activo);
    setEditPassword('');
    setMostrarEditPassword(false);
    setMensajeEditUsuario(null);
    setErrorEditUsuario(null);
  };

  const guardarEdicionUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!usuarioEditando) return;
    if (!editNombre.trim()) {
      setErrorEditUsuario('El nombre de usuario es obligatorio.');
      return;
    }
    if (editPassword && editPassword.length < 4) {
      setErrorEditUsuario('La nueva contraseña debe tener mínimo 4 caracteres.');
      return;
    }

    setGuardandoEditUsuario(true);
    setErrorEditUsuario(null);
    setMensajeEditUsuario(null);

    try {
      const payload: any = {
        usuario: editNombre.trim(),
        activo: editActivo,
        rolId: editRolId !== '' ? Number(editRolId) : undefined,
      };
      if (editPassword.trim()) {
        payload.password = editPassword.trim();
      }

      const res = await api.put(`/config/usuarios/${usuarioEditando.Id}`, payload);
      setMensajeEditUsuario(res.data?.mensaje || 'Usuario actualizado correctamente.');
      await cargar();
      setTimeout(() => {
        setUsuarioEditando(null);
        setMensajeEditUsuario(null);
      }, 1000);
    } catch (err: any) {
      setErrorEditUsuario(err?.response?.data?.mensaje || err?.message || 'Error al actualizar usuario.');
    } finally {
      setGuardandoEditUsuario(false);
    }
  };

  type AuditoriaRow = {
    Id: number;
    UsuarioId: number | null;
    Usuario: string | null;
    Modulo: string;
    Accion: string;
    Metodo: string | null;
    Ruta: string | null;
    Entidad: string | null;
    EntidadId: string | null;
    Estado: string;
    HttpStatus: number | null;
    ErrorMensaje: string | null;
    Fecha: string | Date;
  };

  const [desdeAud, setDesdeAud] = useState(hoy);
  const [hastaAud, setHastaAud] = useState(hoy);
  const [usuarioAud, setUsuarioAud] = useState<number | ''>('');
  const [auditoria, setAuditoria] = useState<AuditoriaRow[]>([]);
  const [audTotal, setAudTotal] = useState(0);
  const [audPage, setAudPage] = useState(1);
  const [audPageSize, setAudPageSize] = useState(50);
  const [cargandoAuditoria, setCargandoAuditoria] = useState(false);
  const [errorAuditoria, setErrorAuditoria] = useState<string | null>(null);

  const consultarAuditoria = async (pageOverride?: number) => {
    setCargandoAuditoria(true);
    setErrorAuditoria(null);
    try {
      const page = pageOverride ?? audPage;
      const res = await api.get('/config/auditoria', {
        params: {
          desde: desdeAud,
          hasta: hastaAud,
          usuarioId: usuarioAud === '' ? 0 : usuarioAud,
          page,
          pageSize: audPageSize,
        },
      });
      setAuditoria(res.data?.items || []);
      setAudTotal(Number(res.data?.total || 0));
      setAudPage(Number(res.data?.page || page));
    } catch (e: any) {
      setErrorAuditoria(
        e?.response?.data?.mensaje || e?.response?.data?.error || e.message || 'Error'
      );
      setAuditoria([]);
      setAudTotal(0);
    } finally {
      setCargandoAuditoria(false);
    }
  };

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
            <span className="text-slate-700">Configuración</span>
          </div>
          <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
            <Settings size={24} className="text-indigo-600" />
            Configuración y Gestión de Usuarios
          </h1>
        </div>
      </div>

      {/* SECCIÓN CONFIGURACIÓN DE MONEDAS Y TASAS */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Coins size={22} />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800 tracking-tight">Monedas y Tasas de Cambio del Sistema</h2>
              <p className="text-xs text-slate-500 font-medium">Configura la moneda principal por defecto y las tasas oficiales de conversión.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setHistorialTasasOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-bold rounded-xl border border-indigo-200 transition-all cursor-pointer shadow-xs"
          >
            <History size={16} />
            <span>Ver Historial de Tasas</span>
          </button>
        </div>

        {mensajeMonedas && (
          <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl flex items-center gap-3 text-emerald-800 text-xs font-bold animate-fadeIn">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{mensajeMonedas}</span>
          </div>
        )}

        {errorMonedas && (
          <div className="bg-red-50 border border-red-200 p-3.5 rounded-xl flex items-center gap-3 text-red-800 text-xs font-bold animate-fadeIn">
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            <span>{errorMonedas}</span>
          </div>
        )}

        <form onSubmit={guardarMonedas} className="space-y-6 pt-1">
          {/* SELECCIÓN DE MONEDAS ACTIVAS */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Monedas Habilitadas en el Sistema
                </h3>
                <p className="text-xs text-slate-500">
                  Activa o desactiva las monedas según la región o cliente. Las monedas inactivas no se mostrarán en ventas, compras, reportes ni comprobantes.
                </p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {monedasActivasForm.length} activa(s)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { id: 'USD' as MonedaTipo, label: 'Dólares Americanos', simbolo: '$', desc: 'Moneda base de referencia' },
                { id: 'VES' as MonedaTipo, label: 'Bolívares Venezolanos', simbolo: 'Bs.', desc: 'Moneda de curso en Venezuela' },
                { id: 'COP' as MonedaTipo, label: 'Pesos Colombianos', simbolo: 'COP$', desc: 'Ventas y compras en Colombia' },
                { id: 'BRL' as MonedaTipo, label: 'Reales Brasileños', simbolo: 'R$', desc: 'Operaciones en frontera Brasil' },
              ].map((m) => {
                const activa = monedasActivasForm.includes(m.id);
                return (
                  <div
                    key={m.id}
                    onClick={() => toggleMoneda(m.id)}
                    className={`cursor-pointer p-4 rounded-2xl border-2 transition-all select-none relative ${
                      activa
                        ? 'border-indigo-600 bg-indigo-50/40 shadow-xs'
                        : 'border-slate-200 bg-slate-50/60 opacity-60 hover:opacity-100 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className={`text-sm font-black px-2.5 py-1 rounded-lg ${activa ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                        {m.simbolo}
                      </span>
                      <span className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${
                        activa ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-slate-200 text-slate-500'
                      }`}>
                        {activa ? 'Activa' : 'Inactiva'}
                      </span>
                    </div>
                    <div className="font-extrabold text-sm text-slate-800">{m.label} ({m.id})</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 font-medium">{m.desc}</div>
                    
                    <div className="mt-3 flex items-center justify-between pt-2 border-t border-slate-200/60 text-xs font-bold">
                      <span className={activa ? 'text-indigo-700' : 'text-slate-400'}>
                        {activa ? '✓ Habilitada' : '✕ Desactivada'}
                      </span>
                      <input
                        type="checkbox"
                        checked={activa}
                        onChange={() => {}}
                        className="w-4 h-4 text-indigo-600 rounded cursor-pointer pointer-events-none"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* MONEDA DEFECTO Y TASAS DE CAMBIO */}
          <div className="pt-2 border-t border-slate-100">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-3">
              Moneda Principal y Tasas Oficiales de Conversión (1 USD)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Moneda Base del Sistema
                </label>
                <select
                  className="w-full border border-slate-300 rounded-xl px-3 py-2.5 font-bold text-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 bg-white"
                  value={monedaDefectoForm}
                  onChange={(e) => setMonedaDefectoForm(e.target.value as MonedaTipo)}
                >
                  {monedasActivasForm.map((m) => (
                    <option key={m} value={m}>
                      {m === 'USD' && 'Dólares (USD $)'}
                      {m === 'VES' && 'Bolívares (VES Bs.)'}
                      {m === 'COP' && 'Pesos Colombianos (COP $)'}
                      {m === 'BRL' && 'Reales Brasileños (BRL R$)'}
                    </option>
                  ))}
                </select>
                <span className="text-[10px] text-slate-500 font-medium">Moneda base del sistema.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-indigo-700 uppercase mb-1">
                  Moneda en Factura / Ticket
                </label>
                <select
                  className="w-full border border-indigo-300 rounded-xl px-3 py-2.5 font-bold text-indigo-900 text-sm focus:ring-2 focus:ring-indigo-500 bg-indigo-50/40"
                  value={monedaTicketForm}
                  onChange={(e) => setMonedaTicketForm(e.target.value as any)}
                >
                  <option value="AUTO">Automática (Usar {monedaDefectoForm})</option>
                  <option value="COP">Pesos Colombianos (COP $)</option>
                  <option value="USD">Dólares Americanos (USD $)</option>
                  <option value="VES">Bolívares (VES Bs.)</option>
                  <option value="BRL">Reales Brasileños (BRL R$)</option>
                </select>
                <span className="text-[10px] text-slate-500 font-medium">Moneda impresa en tickets.</span>
              </div>

              {/* Tasa COP */}
              <div className={monedasActivasForm.includes('COP') ? '' : 'opacity-40'}>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Tasa COP (Pesos / 1 USD)
                  </label>
                  {!monedasActivasForm.includes('COP') && (
                    <span className="text-[9px] bg-slate-200 text-slate-600 font-bold px-1.5 py-0.5 rounded">Inactiva</span>
                  )}
                </div>
                <NumericInput
                  step="any"
                  disabled={!monedasActivasForm.includes('COP')}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono text-sm font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
                  value={tasaCOPForm}
                  onChange={(e) => setTasaCOPForm(Number(e.target.value))}
                  placeholder="Ej. 4000"
                />
              </div>

              {/* Tasa VES */}
              <div className={monedasActivasForm.includes('VES') ? '' : 'opacity-40'}>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Tasa VES (Bolívares / 1 USD)
                  </label>
                  {!monedasActivasForm.includes('VES') && (
                    <span className="text-[9px] bg-slate-200 text-slate-600 font-bold px-1.5 py-0.5 rounded">Inactiva</span>
                  )}
                </div>
                <NumericInput
                  step="any"
                  disabled={!monedasActivasForm.includes('VES')}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono text-sm font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
                  value={tasaVESForm}
                  onChange={(e) => setTasaVESForm(Number(e.target.value))}
                  placeholder="Ej. 820"
                />
              </div>

              {/* Tasa BRL */}
              <div className={monedasActivasForm.includes('BRL') ? '' : 'opacity-40'}>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Tasa BRL (Reales / 1 USD)
                  </label>
                  {!monedasActivasForm.includes('BRL') && (
                    <span className="text-[9px] bg-slate-200 text-slate-600 font-bold px-1.5 py-0.5 rounded">Inactiva</span>
                  )}
                </div>
                <NumericInput
                  step="any"
                  disabled={!monedasActivasForm.includes('BRL')}
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 font-mono text-sm font-bold text-slate-800 focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
                  value={tasaBRLForm}
                  onChange={(e) => setTasaBRLForm(Number(e.target.value))}
                  placeholder="Ej. 5.5"
                />
              </div>
            </div>
          </div>

          {/* TARJETA DE SINCRONIZACIÓN AUTOMÁTICA BCV */}
          <div className="bg-gradient-to-r from-cyan-50/70 to-slate-50 border border-cyan-200/80 rounded-2xl p-4.5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-cyan-100 text-cyan-700 rounded-xl shrink-0 mt-0.5">
                  <Globe size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-black text-slate-800">
                      Actualización Automática Diaria de Tasa BCV
                    </h4>
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 border border-cyan-300">
                      Oficial Venezuela
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    El sistema consulta periódicamente la tasa oficial publicada por el Banco Central de Venezuela (BCV), actualizando el sistema y registrando la variación en el historial.
                  </p>
                  {bcvInfo?.ultimaTasa ? (
                    <div className="flex items-center gap-2 mt-1.5 text-[11px] text-slate-500 font-medium">
                      <span>Última tasa oficial: <strong className="text-slate-800 font-mono">{bcvInfo.ultimaTasa.toLocaleString('es-VE', { maximumFractionDigits: 4 })} Bs.</strong></span>
                      {bcvInfo.fecha && (
                        <span>• Reportada: {new Date(bcvInfo.fecha).toLocaleDateString('es-VE')}</span>
                      )}
                    </div>
                  ) : null}
                </div>
              </div>

              <button
                type="button"
                onClick={sincronizarBCVAhora}
                disabled={sincronizandoBCV}
                className="shrink-0 flex items-center justify-center gap-2 px-3.5 py-2 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <RefreshCw size={14} className={sincronizandoBCV ? "animate-spin" : ""} />
                <span>{sincronizandoBCV ? 'Sincronizando...' : 'Sincronizar BCV Ahora'}</span>
              </button>
            </div>

            <div className="pt-2 border-t border-cyan-200/60 flex items-center gap-2.5">
              <input
                type="checkbox"
                id="autoActualizarBCV"
                checked={autoActualizarBCVForm}
                onChange={(e) => setAutoActualizarBCVForm(e.target.checked)}
                className="w-4 h-4 text-cyan-600 rounded border-slate-300 focus:ring-cyan-500 cursor-pointer"
              />
              <label htmlFor="autoActualizarBCV" className="text-xs font-bold text-slate-800 cursor-pointer">
                Habilitar actualización automática diaria en segundo plano
              </label>
            </div>
          </div>

          <div className="md:col-span-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 flex items-center gap-3">
            <input
              type="checkbox"
              id="recalcularPrecios"
              checked={recalcularPrecios}
              onChange={(e) => setRecalcularPrecios(e.target.checked)}
              className="w-4 h-4 text-indigo-600 rounded border-slate-300 focus:ring-indigo-500 cursor-pointer"
            />
            <label htmlFor="recalcularPrecios" className="text-xs font-bold text-slate-700 cursor-pointer">
              Recalcular automáticamente los precios y costos en COP/VES del catálogo de inventario según las nuevas tasas al guardar.
            </label>
          </div>

          <div className="md:col-span-4 flex justify-end">
            <button
              type="submit"
              disabled={guardandoMonedas}
              className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              {guardandoMonedas ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save size={15} /> Guardar Configuración de Monedas
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* SECCIÓN CONFIGURACIÓN DE FORMATO DE IMPRESIÓN (80MM / 58MM) */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-blue-600 rounded-xl">
              <Printer size={22} />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800 tracking-tight">Formato de Impresión de Tickets</h2>
              <p className="text-xs text-slate-500 font-medium">Configura el ancho de papel de tu impresora térmica para ajustar el diseño y márgenes.</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => handlePrintTest()}
            className="flex items-center gap-2 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold rounded-xl border border-blue-200 transition-all cursor-pointer shadow-xs"
            title="Enviar ticket de prueba a la impresora térmica"
          >
            <Printer size={16} />
            <span>Imprimir Ticket de Prueba</span>
          </button>
        </div>

        {mensajeImpresion && (
          <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl flex items-center gap-3 text-emerald-800 text-xs font-bold animate-fadeIn">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{mensajeImpresion}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          {/* FORMATO 80 MM */}
          <div
            onClick={() => setFormatoImpresionForm('80mm')}
            className={`cursor-pointer p-5 rounded-2xl border-2 transition-all relative select-none flex flex-col justify-between ${
              formatoImpresionForm === '80mm'
                ? 'border-indigo-600 bg-indigo-50/40 shadow-xs ring-2 ring-indigo-500/20'
                : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className={`text-xs font-black px-2.5 py-1 rounded-lg uppercase tracking-wider ${
                  formatoImpresionForm === '80mm' ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  Ticket 80 mm
                </span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                  Estándar / Sobremesa
                </span>
              </div>
              <h3 className="text-base font-black text-slate-800">Formato Ancho (80 mm)</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Recomendado para impresoras de punto de venta de sobremesa. Letra clara, más columnas por renglón y diseño espacioso.
              </p>
              
              <div className="mt-4 p-3 bg-white/80 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1 font-mono">
                <div>• <strong>Ancho útil:</strong> 72 mm ~ 80 mm</div>
                <div>• <strong>Columnas:</strong> 42 a 48 columnas estándar</div>
                <div>• <strong>Modelos:</strong> Epson TM-T20/T88, Xprinter, Bixolon, Star</div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
              <span className={formatoImpresionForm === '80mm' ? 'text-indigo-700' : 'text-slate-500'}>
                {formatoImpresionForm === '80mm' ? '✓ Seleccionado actualmente' : 'Hacer clic para seleccionar'}
              </span>
              <input
                type="radio"
                name="formatoImpresion"
                checked={formatoImpresionForm === '80mm'}
                onChange={() => setFormatoImpresionForm('80mm')}
                className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 cursor-pointer pointer-events-none"
              />
            </div>
          </div>

          {/* FORMATO 58 MM */}
          <div
            onClick={() => setFormatoImpresionForm('58mm')}
            className={`cursor-pointer p-5 rounded-2xl border-2 transition-all relative select-none flex flex-col justify-between ${
              formatoImpresionForm === '58mm'
                ? 'border-indigo-600 bg-indigo-50/40 shadow-xs ring-2 ring-indigo-500/20'
                : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className={`text-xs font-black px-2.5 py-1 rounded-lg uppercase tracking-wider ${
                  formatoImpresionForm === '58mm' ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  Ticket 58 mm
                </span>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                  Compacto / Portátil
                </span>
              </div>
              <h3 className="text-base font-black text-slate-800">Formato Estrecho (58 mm)</h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                Diseñado exclusivamente para impresoras térmicas compactas, mini impresoras Bluetooth o terminales móviles POS.
              </p>
              
              <div className="mt-4 p-3 bg-white/80 rounded-xl border border-slate-200/80 text-[11px] text-slate-600 space-y-1 font-mono">
                <div>• <strong>Ancho útil:</strong> 48 mm ~ 52 mm</div>
                <div>• <strong>Columnas:</strong> 32 columnas optimizadas</div>
                <div>• <strong>Modelos:</strong> POS-58, Goojprt, Netum, Mini térmicas BT</div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs font-bold">
              <span className={formatoImpresionForm === '58mm' ? 'text-indigo-700' : 'text-slate-500'}>
                {formatoImpresionForm === '58mm' ? '✓ Seleccionado actualmente' : 'Hacer clic para seleccionar'}
              </span>
              <input
                type="radio"
                name="formatoImpresion"
                checked={formatoImpresionForm === '58mm'}
                onChange={() => setFormatoImpresionForm('58mm')}
                className="w-4 h-4 text-indigo-600 focus:ring-indigo-500 cursor-pointer pointer-events-none"
              />
            </div>
          </div>
        </div>

        {/* SELECTOR DE MONEDA POR DEFECTO EN LA FACTURA */}
        <div className="pt-3 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
                <Coins size={16} className="text-indigo-600" />
                Moneda por Defecto en la Factura / Ticket
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                Selecciona en qué moneda se expresarán los precios, subtotales y total del ticket impreso.
              </p>
            </div>
            <span className="text-[11px] font-black uppercase px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
              Impresión activa: {monedaTicketForm === 'AUTO' ? `AUTO (${monedaDefectoForm})` : monedaTicketForm}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              {
                id: 'AUTO' as const,
                label: 'Automática',
                sub: `Usa moneda principal (${monedaDefectoForm})`,
                badge: 'AUTO',
              },
              {
                id: 'COP' as const,
                label: 'Pesos Colombianos',
                sub: 'Precios y total en COP ($)',
                badge: 'COP $',
              },
              {
                id: 'USD' as const,
                label: 'Dólares Americanos',
                sub: 'Precios y total en USD ($)',
                badge: 'USD $',
              },
              {
                id: 'VES' as const,
                label: 'Bolívares',
                sub: 'Precios y total en VES (Bs.)',
                badge: 'VES Bs.',
              },
              {
                id: 'BRL' as const,
                label: 'Reales Brasileños',
                sub: 'Precios y total en BRL (R$)',
                badge: 'BRL R$',
              },
            ].map((opt) => {
              const seleccionado = monedaTicketForm === opt.id;
              return (
                <div
                  key={opt.id}
                  onClick={() => setMonedaTicketForm(opt.id)}
                  className={`cursor-pointer p-3.5 rounded-xl border-2 transition-all select-none flex flex-col justify-between ${
                    seleccionado
                      ? 'border-indigo-600 bg-indigo-50/50 shadow-xs ring-2 ring-indigo-500/20'
                      : 'border-slate-200 bg-slate-50/40 hover:border-slate-300'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded-md uppercase ${
                        seleccionado ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-700'
                      }`}>
                        {opt.badge}
                      </span>
                      <input
                        type="radio"
                        name="monedaTicketRadio"
                        checked={seleccionado}
                        onChange={() => setMonedaTicketForm(opt.id)}
                        className="w-3.5 h-3.5 text-indigo-600 focus:ring-indigo-500 cursor-pointer pointer-events-none"
                      />
                    </div>
                    <div className="font-extrabold text-xs text-slate-800">{opt.label}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">{opt.sub}</div>
                  </div>
                  <div className="mt-2.5 pt-2 border-t border-slate-200/60 text-[10px] font-bold">
                    <span className={seleccionado ? 'text-indigo-700' : 'text-slate-400'}>
                      {seleccionado ? '✓ Seleccionada' : 'Elegir moneda'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={guardarImpresion}
            disabled={guardandoImpresion}
            className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
          >
            {guardandoImpresion ? (
              <>
                <RefreshCw size={15} className="animate-spin" /> Guardando...
              </>
            ) : (
              <>
                <Save size={15} /> Guardar Formato de Impresión
              </>
            )}
          </button>
        </div>
      </div>

      {/* SECCIÓN CONFIGURACIÓN DE BASE DE DATOS (SQL SERVER) */}
      <div className={`bg-white border rounded-2xl shadow-sm p-6 space-y-5 transition-all ${
        desbloqueadoDev ? 'border-indigo-300 ring-2 ring-indigo-500/20' : 'border-slate-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${desbloqueadoDev ? 'bg-indigo-50 text-indigo-600' : 'bg-slate-100 text-slate-600'}`}>
              <Database size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-800 tracking-tight">Conexión a Base de Datos (SQL Server)</h2>
                {dbConectado === true ? (
                  <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                    <CheckCircle2 size={11} /> Conectado ({dbName || 'Activa'})
                  </span>
                ) : dbConectado === false ? (
                  <span className="text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-300 flex items-center gap-1">
                    <AlertCircle size={11} /> Desconectado
                  </span>
                ) : null}
                {desbloqueadoDev ? (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                    <Unlock size={11} /> Desbloqueado
                  </span>
                ) : (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 flex items-center gap-1">
                    <Lock size={11} /> Protegido
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium">
                Configura el servidor, credenciales y nombre de base de datos para no estar anclado a un mismo nombre por cliente
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {!desbloqueadoDev ? (
              <button
                type="button"
                onClick={handleAbrirModalDev}
                className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <KeyRound size={14} /> Desbloquear para Editar
              </button>
            ) : (
              <button
                type="button"
                onClick={handleBloquearDev}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Lock size={14} /> Bloquear
              </button>
            )}
          </div>
        </div>

        <form onSubmit={handleGuardarDbConfig} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Servidor / IP de SQL Server
              </label>
              <div className="relative">
                <Server size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  disabled={!desbloqueadoDev}
                  placeholder="127.0.0.1 o localhost o IP de red"
                  value={dbHost}
                  onChange={(e) => setDbHost(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:bg-slate-100"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Puerto
              </label>
              <input
                type="number"
                required
                disabled={!desbloqueadoDev}
                placeholder="1433"
                value={dbPort}
                onChange={(e) => setDbPort(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Usuario SQL Server
              </label>
              <input
                type="text"
                required
                disabled={!desbloqueadoDev}
                placeholder="dashboard o sa"
                value={dbUsername}
                onChange={(e) => setDbUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 uppercase mb-1">
                Contraseña SQL Server
              </label>
              <div className="relative">
                <input
                  type={dbMostrarPassword ? 'text' : 'password'}
                  disabled={!desbloqueadoDev}
                  placeholder="•••••••• (dejar en blanco para no cambiar)"
                  value={dbPassword}
                  onChange={(e) => setDbPassword(e.target.value)}
                  className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:bg-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setDbMostrarPassword(!dbMostrarPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {dbMostrarPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-bold text-slate-600 uppercase">
                Nombre de la Base de Datos
              </label>
              {basesDisponiblesDb.length > 0 && (
                <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                  {basesDisponiblesDb.length} bases detectadas en SQL Server
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Database size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  required
                  list="lista-bases-datos-config"
                  disabled={!desbloqueadoDev}
                  placeholder="Ej. DB_SJQVTA o nombre específico del cliente"
                  value={dbName}
                  onChange={(e) => setDbName(e.target.value)}
                  className="w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-bold text-indigo-900 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 disabled:opacity-60 disabled:bg-slate-100"
                />
                <datalist id="lista-bases-datos-config">
                  {basesDisponiblesDb.map((db) => (
                    <option key={db} value={db} />
                  ))}
                </datalist>
              </div>

              {basesDisponiblesDb.length > 0 && (
                <select
                  disabled={!desbloqueadoDev}
                  value={basesDisponiblesDb.includes(dbName) ? dbName : ''}
                  onChange={(e) => {
                    if (e.target.value) setDbName(e.target.value);
                  }}
                  className="px-3.5 py-2.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 outline-none cursor-pointer disabled:opacity-60"
                  title="Seleccionar de bases de datos detectadas"
                >
                  <option value="">-- Seleccionar --</option>
                  {basesDisponiblesDb.map((db) => (
                    <option key={db} value={db}>{db}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {resultadoPruebaDb && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex items-start gap-2.5 animate-fadeIn ${
                resultadoPruebaDb.success
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {resultadoPruebaDb.success ? (
                <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold">
                  {resultadoPruebaDb.success ? 'Conexión Exitosa con SQL Server' : 'Fallo de Conexión'}
                </div>
                <div className="text-[11px] mt-0.5">{resultadoPruebaDb.mensaje}</div>
              </div>
            </div>
          )}

          {mensajeDb && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-900 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>{mensajeDb}</span>
            </div>
          )}

          {errorDb && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span>{errorDb}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={handleProbarConexionDb}
              disabled={probandoDb || !dbHost.trim() || !dbUsername.trim()}
              className="py-2.5 px-4 bg-slate-100 hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 font-bold rounded-xl text-xs border border-slate-200 transition-all flex items-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {probandoDb ? (
                <>
                  <RefreshCw size={14} className="animate-spin text-indigo-600" />
                  <span>Probando conexión...</span>
                </>
              ) : (
                <>
                  <Database size={14} />
                  <span>Probar Conexión y Detectar Bases</span>
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={guardandoDb || !desbloqueadoDev || !dbName.trim()}
              className="py-2.5 px-5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-bold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              {guardandoDb ? (
                <>
                  <RefreshCw size={14} className="animate-spin" />
                  <span>Guardando y Reconectando...</span>
                </>
              ) : (
                <>
                  <Save size={14} />
                  <span>Guardar y Reconectar Base de Datos</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {/* SECCIÓN CONFIGURACIÓN DE IDENTIDAD Y DATOS DE LA EMPRESA */}
      <div className={`bg-white border rounded-2xl shadow-sm p-6 space-y-5 transition-all ${
        desbloqueadoDev ? 'border-purple-300 ring-2 ring-purple-500/20' : 'border-slate-200'
      }`}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-xl ${desbloqueadoDev ? 'bg-emerald-50 text-emerald-600' : 'bg-purple-50 text-purple-600'}`}>
              {desbloqueadoDev ? <ShieldCheck size={22} /> : <Building2 size={22} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-800 tracking-tight">Datos de la Empresa y Personalización</h2>
                {desbloqueadoDev ? (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
                    <Unlock size={11} /> Desbloqueado
                  </span>
                ) : (
                  <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1">
                    <Lock size={11} /> Protegido
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 font-medium">Personaliza el nombre de tu tienda, RIF, dirección y mensajes impresos en tickets y comprobantes.</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {desbloqueadoDev ? (
              <button
                type="button"
                onClick={handleBloquearDev}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs border border-slate-200 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Lock size={14} className="text-slate-500" />
                <span>Bloquear Módulo</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAbrirModalDev}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-sm transition-all flex items-center gap-1.5 cursor-pointer"
              >
                <KeyRound size={14} />
                <span>Desbloquear con Clave</span>
              </button>
            )}
          </div>
        </div>

        {!desbloqueadoDev && (
          <div className="bg-amber-50/80 border border-amber-200/90 p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-amber-900 text-xs animate-fadeIn">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 text-amber-700 rounded-lg shrink-0">
                <Lock size={18} />
              </div>
              <div>
                <div className="font-bold text-amber-950">Módulo Protegido para Administrador / Desarrollador</div>
                <div className="text-amber-800 text-[11px] mt-0.5 font-medium">
                  Esta sección define la identidad comercial y fiscal del cliente. Para editar o guardar cambios, introduce tu clave maestra.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleAbrirModalDev}
              className="shrink-0 px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-lg text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <KeyRound size={13} /> Desbloquear
            </button>
          </div>
        )}

        {mensajeEmpresa && (
          <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl flex items-center gap-3 text-emerald-800 text-xs font-bold animate-fadeIn">
            <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
            <span>{mensajeEmpresa}</span>
          </div>
        )}

        {errorEmpresa && (
          <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-xl flex items-center gap-3 text-rose-800 text-xs font-bold animate-fadeIn">
            <AlertCircle size={18} className="text-rose-600 shrink-0" />
            <span>{errorEmpresa}</span>
          </div>
        )}

        <form onSubmit={handleGuardarEmpresa} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Nombre de la Tienda */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <Store size={14} className="text-purple-600" />
                Nombre Comercial de la Tienda
              </label>
              <input
                type="text"
                required
                disabled={!desbloqueadoDev}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                value={empresaForm.nombreTienda}
                onChange={(e) => setEmpresaForm({ ...empresaForm, nombreTienda: e.target.value })}
                placeholder="Ej. Inversiones Farmavida, C.A."
              />
              <p className="text-[10px] text-slate-400 font-medium mt-1">Aparece en el menú lateral, login, tickets y ventana del sistema.</p>
            </div>

            {/* Slogan o Subtítulo */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <FileText size={14} className="text-purple-600" />
                Slogan / Sucursal / Subtítulo
              </label>
              <input
                type="text"
                disabled={!desbloqueadoDev}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                value={empresaForm.sloganTienda}
                onChange={(e) => setEmpresaForm({ ...empresaForm, sloganTienda: e.target.value })}
                placeholder="Ej. Sucursal Las Corubas"
              />
              <p className="text-[10px] text-slate-400 font-medium mt-1">Subtítulo secundario visible bajo el nombre comercial.</p>
            </div>

            {/* RIF / Identificación Fiscal */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <Building2 size={14} className="text-purple-600" />
                RIF / NIT / Identificación Fiscal
              </label>
              <input
                type="text"
                disabled={!desbloqueadoDev}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-mono font-bold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                value={empresaForm.rifTienda}
                onChange={(e) => setEmpresaForm({ ...empresaForm, rifTienda: e.target.value })}
                placeholder="Ej. J-31245678-0"
              />
              <p className="text-[10px] text-slate-400 font-medium mt-1">Se imprime en el encabezado de las facturas y tickets térmicos.</p>
            </div>

            {/* Teléfono de Contacto */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <Phone size={14} className="text-purple-600" />
                Teléfono de Contacto
              </label>
              <input
                type="text"
                disabled={!desbloqueadoDev}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                value={empresaForm.telefonoTienda}
                onChange={(e) => setEmpresaForm({ ...empresaForm, telefonoTienda: e.target.value })}
                placeholder="Ej. +58 412-1234567"
              />
              <p className="text-[10px] text-slate-400 font-medium mt-1">Teléfono o WhatsApp impreso en el ticket para atención al cliente.</p>
            </div>

            {/* Dirección del Local */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <MapPin size={14} className="text-purple-600" />
                Dirección Física del Local
              </label>
              <input
                type="text"
                disabled={!desbloqueadoDev}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                value={empresaForm.direccionTienda}
                onChange={(e) => setEmpresaForm({ ...empresaForm, direccionTienda: e.target.value })}
                placeholder="Ej. Av. Universidad, Edif. Centro, Local 1"
              />
              <p className="text-[10px] text-slate-400 font-medium mt-1">Ubicación física que se muestra en el encabezado del ticket.</p>
            </div>

            {/* Mensaje al Pie del Ticket */}
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <FileText size={14} className="text-purple-600" />
                Mensaje al Pie del Ticket
              </label>
              <input
                type="text"
                disabled={!desbloqueadoDev}
                className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500 disabled:border-slate-200 disabled:cursor-not-allowed"
                value={empresaForm.mensajeTicket}
                onChange={(e) => setEmpresaForm({ ...empresaForm, mensajeTicket: e.target.value })}
                placeholder="Ej. ¡Gracias por su compra, vuelva pronto!"
              />
              <p className="text-[10px] text-slate-400 font-medium mt-1">Frase de despedida o cortesía al final del comprobante.</p>
            </div>
          </div>

          <div className="flex justify-end pt-2">
            {desbloqueadoDev ? (
              <button
                type="submit"
                disabled={guardandoEmpresa}
                className="px-6 py-2.5 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs shadow-sm flex items-center gap-2 transition-colors disabled:opacity-50 cursor-pointer"
              >
                {guardandoEmpresa ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" /> Guardando...
                  </>
                ) : (
                  <>
                    <Save size={15} /> Guardar Datos de la Empresa
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handleAbrirModalDev}
                className="px-5 py-2.5 bg-slate-100 hover:bg-purple-50 text-slate-600 hover:text-purple-700 border border-slate-200 rounded-xl font-bold text-xs shadow-2xs flex items-center gap-2 transition-all cursor-pointer"
              >
                <Lock size={15} /> Desbloquear para Editar
              </button>
            )}
          </div>
        </form>
      </div>

      {/* MODAL DE AUTORIZACIÓN DE DESARROLLADOR */}
      {modalDevOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-purple-50 to-indigo-50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-purple-600 text-white rounded-xl shadow-xs">
                  <KeyRound size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">Acceso de Desarrollador</h3>
                  <p className="text-xs text-slate-500 font-medium">Autorización exclusiva para personalización</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalDevOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-white/80 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleVerificarClaveDev} className="p-6 space-y-4">
              <div className="text-xs text-slate-600 leading-relaxed">
                Ingresa tu <strong>clave maestra de desarrollador</strong> para habilitar la edición de los datos fiscales y comerciales de este cliente.
              </div>

              {errorModalDev && (
                <div className="bg-rose-50 border border-rose-200 p-3 rounded-xl flex items-center gap-2.5 text-rose-800 text-xs font-bold">
                  <AlertCircle size={16} className="text-rose-600 shrink-0" />
                  <span>{errorModalDev}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1.5">
                  Clave Maestra de Desarrollador
                </label>
                <div className="relative">
                  <input
                    type={mostrarClaveDev ? 'text' : 'password'}
                    autoFocus
                    required
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm font-bold text-slate-800 focus:ring-2 focus:ring-purple-500 focus:border-purple-500 outline-none transition-all placeholder:text-slate-400 font-mono"
                    placeholder="Introduce tu clave..."
                    value={claveDevInput}
                    onChange={(e) => setClaveDevInput(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarClaveDev(!mostrarClaveDev)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {mostrarClaveDev ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400 mt-1.5">
                  Clave configurada en el archivo <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-purple-700">.env</code> del sistema.
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalDevOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 hover:bg-slate-50 font-bold rounded-xl text-xs transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={verificandoDev}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-xl text-xs shadow-xs transition-colors flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {verificandoDev ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" /> Verificando...
                    </>
                  ) : (
                    <>
                      <Unlock size={14} /> Desbloquear
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* NOTIFICACIONES AUTOMÁTICAS DE CIERRE DE CAJA A GERENCIA        */}
      {/* ============================================================== */}
      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-6 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-gradient-to-br from-emerald-500 to-teal-600 text-white rounded-2xl shadow-sm">
              <Bell size={24} />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                Notificaciones de Cierre de Caja a Gerencia
                <span className="text-xs bg-emerald-100 text-emerald-800 font-bold px-2.5 py-0.5 rounded-full">
                  Automático
                </span>
              </h2>
              <p className="text-xs text-slate-500 font-medium">
                Envío de reporte al cerrar caja con total de ventas, desglose de montos recibidos y alerta de artículos agotados.
              </p>
            </div>
          </div>

          {/* Toggle Activo / Inactivo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setNotifForm({ ...notifForm, activo: !notifForm.activo })}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 ${
                notifForm.activo
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white ring-2 ring-emerald-400/50'
                  : 'bg-rose-100 hover:bg-rose-200 text-rose-800 border border-rose-300'
              }`}
            >
              <div className={`w-3 h-3 rounded-full ${notifForm.activo ? 'bg-white animate-pulse' : 'bg-rose-600'}`} />
              {notifForm.activo ? '✓ Envío Automático Activado' : '✕ Envío Desactivado (Clic para Activar)'}
            </button>
          </div>
        </div>

        {/* Banner Informativo */}
        <div className="bg-gradient-to-r from-emerald-50 via-teal-50 to-blue-50 border border-emerald-200/80 rounded-xl p-4 mb-6 flex items-start gap-3">
          <CheckCircle2 size={18} className="text-emerald-600 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-700 leading-relaxed">
            <strong className="text-emerald-950 font-bold">Reporte Gerencial Completo: </strong>
            Al registrar el cierre de cualquier turno o caja, el sistema compila las ventas totales en USD, la relación de pagos recibida por el cajero (declarado vs sistema) y el listado de productos vendidos, 
            <strong className="text-rose-700 font-bold"> destacando en rojo urgente los artículos que quedaron en cero stock </strong> 
            para reposición o pedidos a proveedores inmediatos.
          </div>
        </div>

        <form onSubmit={handleGuardarNotificaciones} className="space-y-6">
          {/* SECCIÓN 1: CONTACTOS DE GERENCIA */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
            <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider mb-3 flex items-center gap-2">
              <Phone size={14} className="text-emerald-600" /> Destinatarios de la Gerente
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Correo Electrónico de la Gerente
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Mail size={16} />
                  </div>
                  <input
                    type="email"
                    className="w-full border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 bg-white"
                    placeholder="ej. gerencia@mitienda.com"
                    value={notifForm.gerenteEmail}
                    onChange={(e) => setNotifForm({ ...notifForm, gerenteEmail: e.target.value })}
                  />
                </div>
                <span className="text-[10px] text-slate-500">Recibirá el informe detallado en formato HTML corporativo.</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  WhatsApp de la Gerente
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                    <Smartphone size={16} />
                  </div>
                  <input
                    type="text"
                    className="w-full border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 bg-white font-mono"
                    placeholder="ej. 584121234567 o +584121234567"
                    value={notifForm.gerenteWhatsapp}
                    onChange={(e) => setNotifForm({ ...notifForm, gerenteWhatsapp: e.target.value })}
                  />
                </div>
                <span className="text-[10px] text-slate-500">Número telefónico con código internacional de país (sin espacios ni guiones).</span>
              </div>
            </div>
          </div>

          {/* SECCIÓN 2: SERVIDOR SMTP (CORREO) */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                <Mail size={14} className="text-blue-600" /> Servidor de Correo Saliente (SMTP)
              </h3>
              <button
                type="button"
                onClick={handleProbarEmail}
                disabled={probandoEmail || !notifForm.gerenteEmail || !notifForm.smtpHost}
                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              >
                {probandoEmail ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" /> Enviando prueba...
                  </>
                ) : (
                  <>
                    <Send size={13} /> Probar Envío de Correo
                  </>
                )}
              </button>
            </div>

            {resPruebaEmail && (
              <div
                className={`mb-3 p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  resPruebaEmail.exito
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {resPruebaEmail.exito ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{resPruebaEmail.mensaje}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 uppercase mb-1">Servidor Host SMTP</label>
                <input
                  type="text"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium bg-white focus:ring-2 focus:ring-blue-500 font-mono"
                  placeholder="ej. smtp.gmail.com o mail.midominio.com"
                  value={notifForm.smtpHost}
                  onChange={(e) => setNotifForm({ ...notifForm, smtpHost: e.target.value })}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Puerto SMTP</label>
                <input
                  type="text"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium bg-white focus:ring-2 focus:ring-blue-500 font-mono"
                  placeholder="587 o 465"
                  value={notifForm.smtpPort}
                  onChange={(e) => setNotifForm({ ...notifForm, smtpPort: e.target.value })}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Seguridad SSL/TLS</label>
                <label className="flex items-center gap-2 mt-2 cursor-pointer">
                  <input
                    type="checkbox"
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    checked={notifForm.smtpSecure}
                    onChange={(e) => setNotifForm({ ...notifForm, smtpSecure: e.target.checked })}
                  />
                  <span className="text-xs font-bold text-slate-700">SSL Directo (Puerto 465)</span>
                </label>
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 uppercase mb-1">Usuario / Correo Emisor</label>
                <input
                  type="text"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium bg-white focus:ring-2 focus:ring-blue-500"
                  placeholder="ej. notificaciones@tienda.com"
                  value={notifForm.smtpUser}
                  onChange={(e) => setNotifForm({ ...notifForm, smtpUser: e.target.value })}
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Contraseña / Token App</label>
                <div className="relative">
                  <input
                    type={mostrarSmtpPass ? 'text' : 'password'}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 pr-8 text-sm font-mono font-medium bg-white focus:ring-2 focus:ring-blue-500"
                    placeholder="Contraseña SMTP"
                    value={notifForm.smtpPass}
                    onChange={(e) => setNotifForm({ ...notifForm, smtpPass: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarSmtpPass(!mostrarSmtpPass)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {mostrarSmtpPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Nombre Remitente</label>
                <input
                  type="text"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium bg-white focus:ring-2 focus:ring-blue-500"
                  placeholder="ej. VentasSoft Notificaciones"
                  value={notifForm.smtpFromName}
                  onChange={(e) => setNotifForm({ ...notifForm, smtpFromName: e.target.value })}
                />
              </div>
            </div>
            <p className="text-[10px] text-slate-500 mt-2">
              💡 Para cuentas de <strong>Gmail</strong>, genera una <em>Contraseña de Aplicación</em> en tu cuenta Google (Seguridad &gt; Verificación en 2 pasos &gt; Contraseñas de aplicaciones) y usa el puerto 587.
            </p>
          </div>

          {/* SECCIÓN 3: API WHATSAPP (SEGUNDO PLANO) */}
          <div className="bg-slate-50/70 border border-slate-200 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-xs font-black uppercase text-slate-700 tracking-wider flex items-center gap-2">
                <MessageSquare size={14} className="text-emerald-600" /> Envío de WhatsApp (API en Segundo Plano)
              </h3>
              <button
                type="button"
                onClick={handleProbarWhatsApp}
                disabled={probandoWhatsApp || !notifForm.gerenteWhatsapp || !notifForm.whatsappApiUrl}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-2xs flex items-center gap-1.5 transition-all disabled:opacity-50 cursor-pointer"
              >
                {probandoWhatsApp ? (
                  <>
                    <RefreshCw size={13} className="animate-spin" /> Enviando prueba...
                  </>
                ) : (
                  <>
                    <Send size={13} /> Probar WhatsApp
                  </>
                )}
              </button>
            </div>

            {resPruebaWhatsApp && (
              <div
                className={`mb-3 p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                  resPruebaWhatsApp.exito
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-800'
                }`}
              >
                {resPruebaWhatsApp.exito ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <span>{resPruebaWhatsApp.mensaje}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  URL del Endpoint API de WhatsApp
                </label>
                <input
                  type="text"
                  className="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-medium bg-white focus:ring-2 focus:ring-emerald-500 font-mono"
                  placeholder="https://api.ultramsg.com/instance.../messages/chat"
                  value={notifForm.whatsappApiUrl}
                  onChange={(e) => setNotifForm({ ...notifForm, whatsappApiUrl: e.target.value })}
                />
                <span className="text-[10px] text-slate-500">
                  Compatible con UltraMsg, Whapi.cloud, microservicios Baileys / WPPConnect o Webhooks HTTP POST.
                </span>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Token / Bearer Key de Autorización (Opcional)
                </label>
                <div className="relative">
                  <input
                    type={mostrarWaToken ? 'text' : 'password'}
                    className="w-full border border-slate-300 rounded-xl px-3 py-2 pr-8 text-sm font-mono font-medium bg-white focus:ring-2 focus:ring-emerald-500"
                    placeholder="Token o Clave secreta de la API"
                    value={notifForm.whatsappApiToken}
                    onChange={(e) => setNotifForm({ ...notifForm, whatsappApiToken: e.target.value })}
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarWaToken(!mostrarWaToken)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {mostrarWaToken ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <span className="text-[10px] text-slate-500">
                  Se enviará como Header de Autorización y en el cuerpo de la petición.
                </span>
              </div>
            </div>
          </div>

          {/* MENSAJES Y BOTÓN GUARDAR */}
          {errorNotif && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-xl flex items-center gap-2 text-xs font-bold">
              <AlertCircle size={16} className="text-rose-600 shrink-0" />
              <span>{errorNotif}</span>
            </div>
          )}

          {mensajeNotif && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-3 rounded-xl flex items-center gap-2 text-xs font-bold">
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
              <span>{mensajeNotif}</span>
            </div>
          )}

          <div className="flex items-center justify-end pt-2">
            <button
              type="submit"
              disabled={guardandoNotif}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs shadow-sm flex items-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
            >
              {guardandoNotif ? (
                <>
                  <RefreshCw size={15} className="animate-spin" /> Guardando...
                </>
              ) : (
                <>
                  <Save size={15} /> Guardar Configuración de Notificaciones
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5 mb-6">
        <h2 className="text-lg font-black text-slate-800 mb-3">Nuevo usuario</h2>

        <form onSubmit={crear} className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-1">
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Usuario</label>
            <input
              className="w-full border rounded-lg px-3 py-2 font-mono"
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoComplete="username"
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Clave</label>
            <input
              type="password"
              className="w-full border rounded-lg px-3 py-2 font-mono"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
          </div>

          <div className="md:col-span-1">
            <label className="block text-xs font-bold text-slate-600 uppercase mb-1">Rol</label>
            <select
              className="w-full border rounded-lg px-3 py-2 font-mono"
              value={rolId}
              onChange={(e) => setRolId(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">Seleccionar…</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.nombre}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 flex gap-3 items-center">
            <button
              disabled={!canCreate}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2 rounded-xl disabled:opacity-50"
            >
              Crear
            </button>
            <button
              type="button"
              onClick={cargar}
              className="border border-gray-200 hover:bg-gray-50 text-slate-700 font-bold px-5 py-2 rounded-xl"
            >
              Recargar
            </button>
          </div>
        </form>

        {error && <div className="mt-4 text-red-600 text-sm font-medium">{error}</div>}
        {mensaje && <div className="mt-4 text-green-700 text-sm font-medium">{mensaje}</div>}
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-black text-slate-800">Usuarios existentes</h2>
            <p className="text-xs text-slate-500">Gestiona los accesos, roles y contraseñas de cada cuenta del sistema.</p>
          </div>
          <span className="text-xs font-bold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-full border border-slate-200">
            {usuarios.length} usuario(s)
          </span>
        </div>

        {cargando ? (
          <div className="text-sm text-slate-600 py-4 flex items-center gap-2">
            <RefreshCw size={16} className="animate-spin text-indigo-600" />
            <span>Cargando usuarios…</span>
          </div>
        ) : usuarios.length === 0 ? (
          <div className="text-sm text-slate-600 py-4">No hay usuarios registrados.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs uppercase font-black text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="text-left p-3">Usuario</th>
                  <th className="text-left p-3">Roles</th>
                  <th className="text-left p-3">Estado</th>
                  <th className="text-right p-3">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {usuarios.map((u) => (
                  <tr key={u.Id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-black text-xs flex items-center justify-center shrink-0 uppercase border border-indigo-200">
                          {u.Usuario.slice(0, 2)}
                        </div>
                        <span className="font-bold text-slate-800 text-sm">{u.Usuario}</span>
                      </div>
                    </td>
                    <td className="p-3">
                      <span className="inline-block px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
                        {u.Roles || 'Sin rol'}
                      </span>
                    </td>
                    <td className="p-3">
                      {u.Activo ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 size={12} className="text-emerald-600" /> Activo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-500 border border-slate-200">
                          Inactivo
                        </span>
                      )}
                    </td>
                    <td className="p-3 text-right">
                      <button
                        type="button"
                        onClick={() => abrirEditarUsuario(u)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition-all border border-indigo-200 cursor-pointer shadow-2xs"
                        title="Modificar usuario, rol o cambiar contraseña"
                      >
                        <Edit2 size={13} />
                        <span>Editar / Clave</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL DE EDICIÓN DE USUARIO Y CAMBIO DE CLAVE */}
      {usuarioEditando && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-200">
            {/* Header */}
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
                  <KeyRound size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-800">Editar Usuario y Clave</h3>
                  <p className="text-xs text-slate-500 font-medium">Modifica los accesos o restablece la contraseña</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setUsuarioEditando(null)}
                className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-200/60 transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Formulario */}
            <form onSubmit={guardarEdicionUsuario} className="p-6 space-y-4">
              {mensajeEditUsuario && (
                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl flex items-center gap-2.5 text-emerald-800 text-xs font-bold animate-fadeIn">
                  <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                  <span>{mensajeEditUsuario}</span>
                </div>
              )}

              {errorEditUsuario && (
                <div className="bg-red-50 border border-red-200 p-3 rounded-xl flex items-center gap-2.5 text-red-800 text-xs font-bold animate-fadeIn">
                  <AlertCircle size={16} className="text-red-600 shrink-0" />
                  <span>{errorEditUsuario}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Nombre de Usuario
                </label>
                <input
                  type="text"
                  required
                  value={editNombre}
                  onChange={(e) => setEditNombre(e.target.value)}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 font-bold text-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 bg-white"
                  placeholder="Nombre de usuario"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Rol Asignado
                </label>
                <select
                  value={editRolId}
                  onChange={(e) => setEditRolId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 font-bold text-slate-800 text-sm focus:ring-2 focus:ring-indigo-500 bg-white"
                >
                  <option value="">Seleccionar rol…</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Estado de la Cuenta
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEditActivo(true)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      editActivo
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 ring-2 ring-emerald-500/20'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <CheckCircle2 size={14} className={editActivo ? 'text-emerald-600' : 'text-slate-400'} />
                    <span>Activo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditActivo(false)}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                      !editActivo
                        ? 'bg-red-50 border-red-300 text-red-800 ring-2 ring-red-500/20'
                        : 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    <X size={14} className={!editActivo ? 'text-red-600' : 'text-slate-400'} />
                    <span>Inactivo</span>
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    Actualizar Contraseña
                  </label>
                  <span className="text-[10px] text-slate-400 font-medium">(Opcional)</span>
                </div>
                <div className="relative">
                  <input
                    type={mostrarEditPassword ? 'text' : 'password'}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="Dejar en blanco para conservar actual"
                    className="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 pr-10 text-sm font-mono text-slate-800 focus:ring-2 focus:ring-indigo-500 bg-white"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setMostrarEditPassword(!mostrarEditPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {mostrarEditPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">
                  Escribe la nueva clave únicamente si deseas cambiarla (mínimo 4 caracteres).
                </p>
              </div>

              {/* Botones de acción */}
              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUsuarioEditando(null)}
                  disabled={guardandoEditUsuario}
                  className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoEditUsuario}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {guardandoEditUsuario ? (
                    <>
                      <RefreshCw size={14} className="animate-spin" /> Guardando...
                    </>
                  ) : (
                    <>
                      <Save size={14} /> Guardar Cambios
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl shadow-sm p-5 mt-6">
        <h2 className="text-lg font-black text-slate-800 mb-3">Movimientos (Auditoría)</h2>
        <p className="text-sm text-slate-600 mb-4">
          Bitácora de acciones por usuario: ventas, compras, inventario y configuración.
        </p>

        <div className="flex flex-wrap gap-3 items-end mb-4">
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Desde</label>
            <input
              type="date"
              className="border rounded-lg px-3 py-2 font-mono text-sm"
              value={desdeAud}
              onChange={(e) => setDesdeAud(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Hasta</label>
            <input
              type="date"
              className="border rounded-lg px-3 py-2 font-mono text-sm"
              value={hastaAud}
              onChange={(e) => setHastaAud(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-gray-500 uppercase mb-1">Usuario (opcional)</label>
            <select
              className="border rounded-lg px-3 py-2 font-mono text-sm"
              value={usuarioAud}
              onChange={(e) => setUsuarioAud(e.target.value === '' ? '' : Number(e.target.value))}
            >
              <option value="">Todos</option>
              {usuarios.map((u) => (
                <option key={u.Id} value={u.Id}>
                  {u.Usuario}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => {
              setAudPage(1);
              consultarAuditoria(1);
            }}
            disabled={cargandoAuditoria}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 py-2 rounded-lg disabled:opacity-50"
          >
            {cargandoAuditoria ? 'Consultando…' : 'Consultar'}
          </button>
        </div>

        {errorAuditoria && <div className="mb-3 text-red-600 text-sm font-medium">{errorAuditoria}</div>}

        <div className="flex flex-wrap gap-3 items-center justify-between mb-3">
          <div className="text-xs font-mono text-slate-600">
            Total: <strong>{audTotal}</strong>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <label className="text-[10px] font-bold text-gray-500 uppercase">Tamaño</label>
            <select
              className="border rounded-lg px-3 py-2 font-mono text-sm"
              value={audPageSize}
              onChange={(e) => {
                const next = Number(e.target.value);
                setAudPageSize(next);
                setAudPage(1);
                // recargar inmediatamente con nuevo tamaño
                setTimeout(() => consultarAuditoria(1), 0);
              }}
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={200}>200</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase font-black text-slate-600">
              <tr>
                <th className="text-left p-3">Fecha</th>
                <th className="text-left p-3">Usuario</th>
                <th className="text-left p-3">Módulo</th>
                <th className="text-left p-3">Acción</th>
                <th className="text-left p-3">Estado</th>
                <th className="text-left p-3">Entidad</th>
                <th className="text-left p-3">Ruta</th>
                <th className="text-left p-3">Detalle</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {auditoria.length === 0 && !cargandoAuditoria ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-400">
                    No hay movimientos para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                auditoria.map((r) => (
                  <tr key={r.Id}>
                    <td className="p-3 font-mono text-xs">
                      {r.Fecha ? new Date(r.Fecha).toLocaleString() : '—'}
                    </td>
                    <td className="p-3 font-mono text-xs">{r.Usuario || '—'}</td>
                    <td className="p-3 font-mono text-xs">{r.Modulo}</td>
                    <td className="p-3 font-mono text-xs">{r.Accion}</td>
                    <td className="p-3 font-mono text-xs">
                      {r.Estado === 'OK' ? (
                        <span className="text-green-700 font-bold">OK</span>
                      ) : (
                        <span className="text-red-700 font-bold">ERROR</span>
                      )}
                    </td>
                    <td className="p-3 font-mono text-xs">
                      {r.Entidad ? `${r.Entidad}${r.EntidadId ? `#${r.EntidadId}` : ''}` : '—'}
                    </td>
                    <td className="p-3 font-mono text-xs">{r.Ruta || '—'}</td>
                    <td className="p-3 font-mono text-xs">
                      {r.Estado === 'OK' ? (
                        <span className="text-slate-600">HTTP {r.HttpStatus ?? ''}</span>
                      ) : (
                        <span className="text-red-700">{r.ErrorMensaje || 'Error'}</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {audTotal > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs font-mono text-slate-600">
              Página <strong>{audPage}</strong> de{' '}
              <strong>{Math.max(1, Math.ceil(audTotal / audPageSize))}</strong>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={cargandoAuditoria || audPage <= 1}
                onClick={() => consultarAuditoria(Math.max(1, audPage - 1))}
                className="border border-gray-200 hover:bg-gray-50 text-slate-700 font-bold px-4 py-2 rounded-lg disabled:opacity-50"
              >
                Anterior
              </button>
              <button
                type="button"
                disabled={
                  cargandoAuditoria || audPage >= Math.max(1, Math.ceil(audTotal / audPageSize))
                }
                onClick={() => consultarAuditoria(audPage + 1)}
                className="border border-gray-200 hover:bg-gray-50 text-slate-700 font-bold px-4 py-2 rounded-lg disabled:opacity-50"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      <ModalHistorialTasas
        isOpen={historialTasasOpen}
        onClose={() => setHistorialTasasOpen(false)}
      />

      {/* Ticket de prueba oculto para impresión */}
      <div style={{ display: 'none' }}>
        <div ref={testTicketRef} style={{ margin: 0, padding: 0 }}>
          <TicketVenta venta={ticketPruebaData} formatoOverride={formatoImpresionForm} />
        </div>
      </div>
    </div>
  );
}

