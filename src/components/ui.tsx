import type { ComponentProps, ReactNode } from "react";

export function cx(...classes: (string | false | null | undefined)[]) {
  return classes.filter(Boolean).join(" ");
}

const baseCampo =
  "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base text-slate-900 " +
  "placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 " +
  "disabled:bg-slate-100";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cx(baseCampo, className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cx(baseCampo, "pr-8", className)} {...props} />;
}

export function Campo({
  rotulo,
  htmlFor,
  dica,
  pendente = false,
  children,
}: {
  rotulo: string;
  htmlFor: string;
  dica?: string;
  /** Obrigatório, mas dá para salvar sem: o bem fica com pendência. */
  pendente?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="block text-sm font-medium text-slate-700">
        {rotulo}
        {pendente && (
          <span className="ml-1 text-amber-700" title="Se ficar em branco, vira pendência">
            •
          </span>
        )}
      </label>
      {children}
      {dica && <p className="text-xs text-slate-500">{dica}</p>}
    </div>
  );
}

const variantesBotao = {
  primario: "bg-blue-700 text-white hover:bg-blue-800 disabled:bg-blue-400",
  secundario:
    "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 disabled:text-slate-400",
  perigo: "border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:text-red-300",
  fantasma: "text-slate-700 hover:bg-slate-100",
};

export type VarianteBotao = keyof typeof variantesBotao;

export function classesBotao(variante: VarianteBotao = "primario", pequeno = false) {
  return cx(
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors",
    "focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 disabled:cursor-not-allowed",
    pequeno ? "px-3 py-1.5 text-sm" : "px-4 py-2.5 text-base",
    variantesBotao[variante],
  );
}

export function Cartao({ className, ...props }: ComponentProps<"section">) {
  return (
    <section
      className={cx("rounded-xl border border-slate-200 bg-white p-4 sm:p-5", className)}
      {...props}
    />
  );
}

export function Titulo({ children, descricao }: { children: ReactNode; descricao?: ReactNode }) {
  return (
    <header className="mb-4">
      <h1 className="text-xl font-semibold text-slate-900 sm:text-2xl">{children}</h1>
      {descricao && <p className="mt-1 text-sm text-slate-600">{descricao}</p>}
    </header>
  );
}

export function Selo({
  children,
  cor = "cinza",
}: {
  children: ReactNode;
  cor?: "cinza" | "verde" | "azul" | "vermelho" | "amarelo";
}) {
  const cores = {
    cinza: "bg-slate-100 text-slate-700",
    verde: "bg-emerald-50 text-emerald-700",
    azul: "bg-blue-50 text-blue-700",
    vermelho: "bg-red-50 text-red-700",
    amarelo: "bg-amber-50 text-amber-800",
  };
  return (
    <span className={cx("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", cores[cor])}>
      {children}
    </span>
  );
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cx(baseCampo, className)} {...props} />;
}
