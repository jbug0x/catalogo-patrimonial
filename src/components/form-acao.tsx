"use client";

import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { estadoInicial, type EstadoForm } from "@/lib/formularios";
import { classesBotao, cx, type VarianteBotao } from "./ui";

type Acao = (estado: EstadoForm, dados: FormData) => Promise<EstadoForm>;

/**
 * Formulário ligado a uma Server Action: mostra o erro ou a mensagem de sucesso
 * devolvidos por ela. Com `limparAoConcluir`, esvazia os campos após sucesso.
 */
export function FormAcao({
  action,
  children,
  className,
  limparAoConcluir = false,
}: {
  action: Acao;
  children: ReactNode;
  className?: string;
  limparAoConcluir?: boolean;
}) {
  const [estado, executar] = useActionState(action, estadoInicial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (estado.sucesso && limparAoConcluir) formRef.current?.reset();
  }, [estado, limparAoConcluir]);

  return (
    <form ref={formRef} action={executar} className={className}>
      {children}
      {estado.erro && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {estado.erro}
        </p>
      )}
      {estado.sucesso && (
        <p role="status" className="mt-2 text-sm text-emerald-700">
          {estado.sucesso}
        </p>
      )}
    </form>
  );
}

export function BotaoEnviar({
  children,
  variante = "primario",
  pequeno = false,
  className,
  textoPendente = "Salvando…",
}: {
  children: ReactNode;
  textoPendente?: string;
  variante?: VarianteBotao;
  pequeno?: boolean;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cx(classesBotao(variante, pequeno), className)}
    >
      {pending ? textoPendente : children}
    </button>
  );
}
