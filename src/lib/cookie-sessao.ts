// Usado pelo proxy e pela autenticação: os dois precisam do mesmo nome.
//
// Cookies não separam portas: com o mesmo nome, entrar no ambiente de testes (3030)
// derrubaria o login da produção (3000) no mesmo endereço.
export const COOKIE_SESSAO = process.env.NODE_ENV === "production" ? "sessao" : "sessao_teste";
