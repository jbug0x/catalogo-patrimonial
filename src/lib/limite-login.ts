import "server-only";

// Bloqueio simples contra tentativa de adivinhar senha: 5 erros seguidos
// num mesmo login bloqueiam esse login por 15 minutos. Fica em memória,
// o que basta para um único servidor (docker-compose).
const MAX_TENTATIVAS = 5;
const JANELA_MS = 15 * 60 * 1000;

const tentativas = new Map<string, { erros: number; desde: number }>();

export function loginBloqueado(login: string) {
  const registro = tentativas.get(login);
  if (!registro) return false;
  if (Date.now() - registro.desde > JANELA_MS) {
    tentativas.delete(login);
    return false;
  }
  return registro.erros >= MAX_TENTATIVAS;
}

export function registrarErroLogin(login: string) {
  const agora = Date.now();
  const registro = tentativas.get(login);
  if (!registro || agora - registro.desde > JANELA_MS) {
    tentativas.set(login, { erros: 1, desde: agora });
  } else {
    registro.erros += 1;
  }
}

export function limparErrosLogin(login: string) {
  tentativas.delete(login);
}
