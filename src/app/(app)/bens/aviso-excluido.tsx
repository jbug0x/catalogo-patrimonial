/** Aparece na lista depois de excluir um bem. `codigo` vem do endereço. */
export function AvisoExcluido({ codigo }: { codigo: unknown }) {
  if (typeof codigo !== "string" || !/^BEM-\d{1,10}$/.test(codigo)) return null;
  return (
    <p role="status" className="sticky top-16 z-[5] mb-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
      {codigo} excluído.
    </p>
  );
}
