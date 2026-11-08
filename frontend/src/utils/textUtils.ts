/**
 * Actualiza el valor de un input a mayúsculas preservando la posición exacta del cursor.
 * Evita el molesto comportamiento de React donde el cursor salta automáticamente al final
 * del texto al editar en el medio de una palabra.
 */
export const handleUppercaseChange = (
  e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  setter: (val: string) => void
) => {
  const target = e.target;
  const start = target.selectionStart;
  const end = target.selectionEnd;
  const upper = target.value.toUpperCase();
  setter(upper);
  requestAnimationFrame(() => {
    if (target && document.activeElement === target && start !== null && end !== null) {
      target.setSelectionRange(start, end);
    }
  });
};
