/**
 * Versão vigente do Termo do Vendedor Parceiro (página /vendedor/termos).
 *
 * O aceite é obrigatório no cadastro via link de convite e fica gravado em
 * sellers.terms_accepted_at + sellers.terms_version (migration 052). Quando o
 * texto do termo mudar de forma relevante, atualize a data aqui — cadastros
 * novos passam a registrar a versão nova; os antigos mantêm a que aceitaram.
 */
export const SELLER_TERMS_VERSION = '2026-12-21';
