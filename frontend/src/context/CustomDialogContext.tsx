import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Info,
  X,
  HelpCircle
} from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  message: string;
  duration?: number;
}

export interface ConfirmOptions {
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'primary' | 'warning';
}

export interface PromptOptions {
  title?: string;
  message: string;
  defaultValue?: string;
  placeholder?: string;
  inputType?: 'text' | 'number';
  min?: number;
  max?: number;
  confirmText?: string;
  cancelText?: string;
}

interface CustomDialogContextType {
  toast: {
    success: (message: string, title?: string, duration?: number) => void;
    error: (message: string, title?: string, duration?: number) => void;
    warning: (message: string, title?: string, duration?: number) => void;
    info: (message: string, title?: string, duration?: number) => void;
  };
  showConfirm: (options: ConfirmOptions) => Promise<boolean>;
  showPrompt: (options: PromptOptions) => Promise<string | null>;
}

const CustomDialogContext = createContext<CustomDialogContextType | undefined>(undefined);

// Referencia global para permitir uso fuera de componentes React si fuera necesario
let globalToast: CustomDialogContextType['toast'] = {
  success: () => {},
  error: () => {},
  warning: () => {},
  info: () => {},
};

let globalShowConfirm: (options: ConfirmOptions) => Promise<boolean> = () => Promise.resolve(false);
let globalShowPrompt: (options: PromptOptions) => Promise<string | null> = () => Promise.resolve(null);

export const toast = {
  success: (message: string, title?: string, duration?: number) => globalToast.success(message, title, duration),
  error: (message: string, title?: string, duration?: number) => globalToast.error(message, title, duration),
  warning: (message: string, title?: string, duration?: number) => globalToast.warning(message, title, duration),
  info: (message: string, title?: string, duration?: number) => globalToast.info(message, title, duration),
};

export const customConfirm = (options: ConfirmOptions | string) => {
  if (typeof options === 'string') {
    return globalShowConfirm({ message: options });
  }
  return globalShowConfirm(options);
};

export const customPrompt = (options: PromptOptions | string, defaultValue?: string) => {
  if (typeof options === 'string') {
    return globalShowPrompt({ message: options, defaultValue });
  }
  return globalShowPrompt(options);
};

export const CustomDialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Estado para el modal de Confirmación
  const [confirmState, setConfirmState] = useState<{
    isOpen: boolean;
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  // Estado para el modal de Prompt (Input)
  const [promptState, setPromptState] = useState<{
    isOpen: boolean;
    options: PromptOptions;
    value: string;
    resolve: (value: string | null) => void;
  } | null>(null);

  const promptInputRef = useRef<HTMLInputElement>(null);

  // Manejo de Toasts
  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback((type: ToastType, message: string, title?: string, duration: number = 4000) => {
    const id = Math.random().toString(36).substring(2, 9);
    const defaultTitle =
      title ||
      (type === 'success'
        ? 'Operación Exitosa'
        : type === 'error'
        ? 'Error'
        : type === 'warning'
        ? 'Atención'
        : 'Sistema de Ventas');

    setToasts((prev) => [...prev, { id, type, title: defaultTitle, message, duration }]);

    if (duration > 0) {
      setTimeout(() => {
        removeToast(id);
      }, duration);
    }
  }, [removeToast]);

  const toastMethods = {
    success: (msg: string, title?: string, dur?: number) => addToast('success', msg, title, dur),
    error: (msg: string, title?: string, dur?: number) => addToast('error', msg, title, dur),
    warning: (msg: string, title?: string, dur?: number) => addToast('warning', msg, title, dur),
    info: (msg: string, title?: string, dur?: number) => addToast('info', msg, title, dur),
  };

  globalToast = toastMethods;

  // Confirmación
  const showConfirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({
        isOpen: true,
        options: {
          title: options.title || 'Confirmación del Sistema',
          message: options.message,
          confirmText: options.confirmText || 'Aceptar',
          cancelText: options.cancelText || 'Cancelar',
          variant: options.variant || 'primary',
        },
        resolve,
      });
    });
  }, []);

  globalShowConfirm = showConfirm;

  // Prompt
  const showPrompt = useCallback((options: PromptOptions): Promise<string | null> => {
    return new Promise((resolve) => {
      setPromptState({
        isOpen: true,
        options: {
          title: options.title || 'Ingreso de Datos',
          message: options.message,
          defaultValue: options.defaultValue ?? '',
          placeholder: options.placeholder ?? '',
          inputType: options.inputType ?? 'text',
          min: options.min,
          max: options.max,
          confirmText: options.confirmText || 'Aceptar',
          cancelText: options.cancelText || 'Cancelar',
        },
        value: options.defaultValue ?? '',
        resolve,
      });
    });
  }, []);

  globalShowPrompt = showPrompt;

  // Enfocar input al abrir prompt
  useEffect(() => {
    if (promptState?.isOpen) {
      setTimeout(() => {
        promptInputRef.current?.focus();
        promptInputRef.current?.select();
      }, 50);
    }
  }, [promptState?.isOpen]);

  // Interceptar window.alert nativo para que nunca muestre "tauri.localhost dice:"
  useEffect(() => {
    const originalAlert = window.alert;

    window.alert = (msg?: any) => {
      const text = String(msg ?? '').trim();
      if (!text) return;

      if (text.startsWith('✅') || text.toLowerCase().includes('éxito') || text.toLowerCase().includes('guardado con éxito')) {
        toastMethods.success(text.replace(/^✅\s*/, ''), 'Sistema de Ventas');
      } else if (text.startsWith('❌') || text.toLowerCase().includes('error') || text.toLowerCase().includes('no permitido')) {
        toastMethods.error(text.replace(/^❌\s*/, ''), 'Atención');
      } else if (text.startsWith('⚠️') || text.toLowerCase().includes('atención') || text.toLowerCase().includes('aviso')) {
        toastMethods.warning(text.replace(/^⚠️\s*/, ''), 'Aviso');
      } else {
        toastMethods.info(text, 'Sistema de Ventas');
      }
    };

    return () => {
      window.alert = originalAlert;
    };
  }, []);

  const handleConfirmClose = (result: boolean) => {
    if (confirmState) {
      confirmState.resolve(result);
      setConfirmState(null);
    }
  };

  const handlePromptSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (promptState) {
      promptState.resolve(promptState.value);
      setPromptState(null);
    }
  };

  const handlePromptCancel = () => {
    if (promptState) {
      promptState.resolve(null);
      setPromptState(null);
    }
  };

  return (
    <CustomDialogContext.Provider value={{ toast: toastMethods, showConfirm, showPrompt }}>
      {children}

      {/* Contenedor Flotante de Toast Notifications */}
      <div className="fixed top-5 right-5 z-[9999] flex flex-col gap-3 max-w-md w-full pointer-events-none px-3">
        {toasts.map((t) => {
          const isSuccess = t.type === 'success';
          const isError = t.type === 'error';
          const isWarning = t.type === 'warning';

          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3.5 p-4 rounded-xl shadow-2xl border backdrop-blur-md transition-all duration-300 animate-in slide-in-from-top-4 fade-in ${
                isSuccess
                  ? 'bg-slate-900/95 border-emerald-500/40 text-emerald-100 shadow-emerald-950/40'
                  : isError
                  ? 'bg-slate-900/95 border-rose-500/40 text-rose-100 shadow-rose-950/40'
                  : isWarning
                  ? 'bg-slate-900/95 border-amber-500/40 text-amber-100 shadow-amber-950/40'
                  : 'bg-slate-900/95 border-indigo-500/40 text-indigo-100 shadow-indigo-950/40'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isSuccess && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
                {isError && <AlertCircle className="w-5 h-5 text-rose-400" />}
                {isWarning && <AlertTriangle className="w-5 h-5 text-amber-400" />}
                {t.type === 'info' && <Info className="w-5 h-5 text-indigo-400" />}
              </div>

              <div className="flex-1 min-w-0">
                <h4 className="text-xs font-bold uppercase tracking-wider opacity-90 mb-0.5">
                  {t.title}
                </h4>
                <p className="text-sm font-medium text-slate-200 leading-snug break-words">
                  {t.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => removeToast(t.id)}
                className="shrink-0 p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
                title="Cerrar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Modal de Confirmación Moderno */}
      {confirmState?.isOpen && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-[#18192c] border border-white/10 rounded-2xl shadow-2xl max-w-md w-full p-6 text-white animate-in zoom-in-95 duration-200">
            <div className="flex items-start gap-4 mb-4">
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                  confirmState.options.variant === 'danger'
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    : confirmState.options.variant === 'warning'
                    ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    : 'bg-indigo-500/20 text-indigo-400 border border-indigo-500/30'
                }`}
              >
                {confirmState.options.variant === 'danger' ? (
                  <AlertCircle className="w-6 h-6" />
                ) : confirmState.options.variant === 'warning' ? (
                  <AlertTriangle className="w-6 h-6" />
                ) : (
                  <HelpCircle className="w-6 h-6" />
                )}
              </div>
              <div>
                <h3 className="text-lg font-bold text-white mb-1">
                  {confirmState.options.title}
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {confirmState.options.message}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="px-4 py-2 text-sm font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 rounded-xl transition-all cursor-pointer"
              >
                {confirmState.options.cancelText}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={`px-5 py-2 text-sm font-bold text-white rounded-xl shadow-lg transition-all cursor-pointer ${
                  confirmState.options.variant === 'danger'
                    ? 'bg-gradient-to-r from-rose-600 to-red-600 hover:from-rose-500 hover:to-red-500 shadow-rose-900/30'
                    : 'bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 shadow-indigo-900/30'
                }`}
              >
                {confirmState.options.confirmText}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Prompt Moderno (para ingreso de cantidades / texto) */}
      {promptState?.isOpen && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-[#18192c] border border-white/10 rounded-2xl shadow-2xl max-w-md w-full p-6 text-white animate-in zoom-in-95 duration-200">
            <form onSubmit={handlePromptSubmit}>
              <div className="flex items-start gap-4 mb-4">
                <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0 bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  <HelpCircle className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h3 className="text-lg font-bold text-white mb-1">
                    {promptState.options.title}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line mb-3">
                    {promptState.options.message}
                  </p>

                  <input
                    ref={promptInputRef}
                    type={promptState.options.inputType || 'text'}
                    min={promptState.options.min}
                    max={promptState.options.max}
                    value={promptState.value}
                    onChange={(e) =>
                      setPromptState((prev) => (prev ? { ...prev, value: e.target.value } : null))
                    }
                    placeholder={promptState.options.placeholder}
                    className="w-full px-4 py-2.5 bg-slate-900/80 border border-indigo-500/40 rounded-xl text-white text-base focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-indigo-400 transition-all font-semibold"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={handlePromptCancel}
                  className="px-4 py-2 text-sm font-semibold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-700/80 border border-white/10 rounded-xl transition-all cursor-pointer"
                >
                  {promptState.options.cancelText}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-bold text-white bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-500 hover:to-blue-500 rounded-xl shadow-lg shadow-indigo-900/30 transition-all cursor-pointer"
                >
                  {promptState.options.confirmText}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </CustomDialogContext.Provider>
  );
};

export const useCustomDialog = () => {
  const context = useContext(CustomDialogContext);
  if (!context) {
    throw new Error('useCustomDialog debe usarse dentro de un CustomDialogProvider');
  }
  return context;
};
