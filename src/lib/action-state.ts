// Retorno padrão das Server Actions chamadas direto do cliente: `error` null
// quando deu certo, mensagem pronta para exibir quando não deu.
//
// Fica fora de `src/actions/` porque arquivos com "use server" só exportam
// funções assíncronas — um módulo só de tipo não pode morar lá.
export type ActionState = { error: string | null };
