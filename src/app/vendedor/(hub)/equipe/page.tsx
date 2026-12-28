import { redirect } from 'next/navigation';

/**
 * A edição da equipe virou a aba Vendedores de /vendedor/usuarios
 * (reforma 28/dez). Mantém a rota antiga redirecionando pra lá.
 */
export default function EquipeHubPage() {
  redirect('/vendedor/usuarios?t=vendedores');
}
