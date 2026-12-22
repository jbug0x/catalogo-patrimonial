"use client";

import {
  createContext,
  startTransition,
  useActionState,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useFormStatus } from "react-dom";
import { estadoInicial, type EstadoForm } from "@/lib/formularios";
import { classesBotao, cx, type VarianteBotao } from "./ui";

type Acao = (estado: EstadoForm, dados: FormData) => Promise<EstadoForm>;

const PendenteContexto = createContext<boolean | null>(null);
const EVENTO_ENVIO = "form-acao:envio";

/**
 * Formulário ligado a uma Server Action: mostra o erro ou a mensagem de sucesso
 * devolvidos por ela.
 * - Com erro, mantém o que foi digitado (o React limparia os campos sozinho).
 * - Com `limparAoConcluir`, esvazia os campos após sucesso.
 * - A mensagem some quando a pessoa volta a digitar ou envia outro formulário da página.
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
  const [estado, executar, pendente] = useActionState(action, estadoInicial);
  const [estadoOculto, setEstadoOculto] = useState<EstadoForm | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const visivel = estado !== estadoOculto;

  useEffect(() => {
    if (estado.sucesso && limparAoConcluir) formRef.current?.reset();
  }, [estado, limparAoConcluir]);

  // Outro formulário da página foi enviado: esconde a mensagem antiga deste.
  useEffect(() => {
    const form = formRef.current;
    const aoEnviar = (e: Event) => {
      if (e.target !== form) setEstadoOculto(estado);
    };
    window.addEventListener(EVENTO_ENVIO, aoEnviar);
    return () => window.removeEventListener(EVENTO_ENVIO, aoEnviar);
  }, [estado]);

  return (
    <form
      ref={formRef}
      // Sem JavaScript o envio cai aqui, por POST; sem isto iria por GET, com a senha na URL.
      action={executar}
      className={className}
      onInput={() => visivel && setEstadoOculto(estado)}
      onSubmit={(e) => {
        e.preventDefault();
        const dados = new FormData(e.currentTarget);
        e.currentTarget.dispatchEvent(new Event(EVENTO_ENVIO, { bubbles: true }));
        startTransition(() => executar(dados));
      }}
    >
      <PendenteContexto value={pendente}>{children}</PendenteContexto>
      {visivel && estado.erro && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {estado.erro}
        </p>
      )}
      {visivel && estado.sucesso && (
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
  const doFormAcao = useContext(PendenteContexto);
  const { pending: doFormNativo } = useFormStatus();
  const pendente = doFormAcao ?? doFormNativo;
  return (
    <button type="submit" disabled={pendente} className={cx(classesBotao(variante, pequeno), className)}>
      {pendente ? textoPendente : children}
    </button>
  );
}
