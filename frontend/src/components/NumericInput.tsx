import React, { forwardRef, useEffect, useState } from 'react';

/**
 * Campo numérico flexible para montos, cantidades y tasas.
 * - Elimina la molestia del "0" atascado: no fuerza el 0 al borrar o iniciar.
 * - Si el usuario escribe sobre un 0 existente (ej. "05"), se reemplaza automáticamente por "5".
 * - Si el usuario presiona punto (".5"), se convierte automáticamente en "0.5".
 * - Convierte comas en puntos automáticamente.
 * - Bloquea letras y caracteres no numéricos.
 * - Reemplazo directo de <input type="number">: compatible con onChange estándar.
 */
export type NumericInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> & {
  value: number | string | null | undefined;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  /** Permite decimales (por defecto true) */
  allowDecimals?: boolean;
  /** Permite números negativos (por defecto false) */
  allowNegative?: boolean;
  /** Muestra el 0 inicial en lugar de dejar la casilla vacía (por defecto false) */
  showZero?: boolean;
  /** Selecciona todo el contenido al enfocar (por defecto true) */
  selectOnFocus?: boolean;
};

const parseNum = (s: string): number => {
  if (s === '' || s === '-' || s === '.' || s === '-.') return 0;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : 0;
};

const formatInicial = (v: NumericInputProps['value'], showZero: boolean): string => {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  if (n === 0 && !showZero) return '';
  return String(v);
};

const sanear = (raw: string, allowDecimals: boolean, allowNegative: boolean): string => {
  let s = raw.replace(/,/g, '.').replace(/[^0-9.\-]/g, '');

  // Signo negativo: solo al inicio y si está permitido
  const negativo = allowNegative && s.startsWith('-');
  s = s.replace(/-/g, '');

  if (allowDecimals) {
    const idx = s.indexOf('.');
    if (idx !== -1) {
      s = s.slice(0, idx + 1) + s.slice(idx + 1).replace(/\./g, '');
    }
  } else {
    s = s.replace(/\./g, '');
  }

  // Si escribe punto directo al inicio (".5"), transformar en "0.5"
  if (s.startsWith('.')) {
    s = '0' + s;
  }

  // Si el usuario escribe un número después de un 0 (ej. "05"), quitar el 0 innecesario -> "5"
  while (s.length > 1 && s.startsWith('0') && s[1] !== '.') {
    s = s.slice(1);
  }

  return (negativo ? '-' : '') + s;
};

export const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(
  (
    {
      value,
      onChange,
      allowDecimals = true,
      allowNegative = false,
      showZero = false,
      selectOnFocus = true,
      onFocus,
      onBlur,
      // Atributos de type="number" que se ignoran en input de texto
      step: _step,
      min: _min,
      max: _max,
      ...rest
    },
    ref
  ) => {
    const [texto, setTexto] = useState<string>(() => formatInicial(value, showZero));

    // Sincroniza cuando el valor cambia desde fuera (ej. botón "Llenar total" o selección de producto)
    useEffect(() => {
      setTexto((actual) => {
        const externo = value === null || value === undefined || value === '' ? 0 : Number(value);
        if (Number.isFinite(externo) && parseNum(actual) === externo) {
          // Si el texto actual representa el mismo valor numérico, no pisar lo que el usuario escribe
          return actual;
        }
        return formatInicial(value, showZero);
      });
    }, [value, showZero]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const limpio = sanear(e.target.value, allowDecimals, allowNegative);
      if (limpio === texto && e.target.value !== texto) {
        // Se intentó escribir un carácter inválido (letra/símbolo): restaurar texto previo
        e.target.value = texto;
        return;
      }
      setTexto(limpio);
      e.target.value = limpio;
      onChange?.(e);
    };

    const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
      if (selectOnFocus) {
        e.target.select();
      }
      onFocus?.(e);
    };

    const handleBlur = (e: React.FocusEvent<HTMLInputElement>) => {
      // Limpiar puntos o signos colgantes si quedaron
      if (texto === '.' || texto === '-' || texto === '-.') {
        setTexto('');
        e.target.value = '';
        onChange?.(e);
      } else if (texto.endsWith('.')) {
        const sinPunto = texto.slice(0, -1);
        setTexto(sinPunto);
        e.target.value = sinPunto;
        onChange?.(e);
      }
      onBlur?.(e);
    };

    return (
      <input
        ref={ref}
        type="text"
        inputMode={allowDecimals ? 'decimal' : 'numeric'}
        autoComplete="off"
        {...rest}
        value={texto}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
      />
    );
  }
);

NumericInput.displayName = 'NumericInput';

export default NumericInput;
