import ContentPage from '@/components/ContentPage';

export const metadata = {
  title: 'Política de Cancelamento',
  description: 'Regras para cancelamento e remarcação de reservas.',
  alternates: { canonical: '/politica-de-cancelamento' },
};

// Regra definida pelo dono em 26/12/2026: reembolso só com 24h+ de
// antecedência; depois do passeio, nunca — exceto cancelamento nosso.
export default function CancelamentoPage() {
  return (
    <ContentPage
      title="Política de Cancelamento"
      intro="Última atualização: dezembro/2026."
    >
      <h2 className="text-2xl font-bold text-gray-800 mt-8 mb-2">1. Cancelamento pelo cliente</h2>
      <ul className="list-disc list-inside space-y-1">
        <li>Até 24 horas antes da saída: reembolso integral (100%)</li>
        <li>Menos de 24 horas antes ou no-show: sem reembolso</li>
        <li>Após a realização do passeio: não há reembolso em nenhuma hipótese</li>
      </ul>
      <p className="mt-2">
        O reembolso é feito pelo mesmo meio do pagamento e pode levar até 7
        dias úteis para refletir.
      </p>

      <h2 className="text-2xl font-bold text-gray-800 mt-8 mb-2">2. Cancelamento pela Nautitour</h2>
      <p>
        Quando a saída é cancelada por nós — por motivos de segurança (mar
        agitado, alerta meteorológico, exigência da Marinha) ou operacionais —
        oferecemos: (a) remarcação para outra data sem custo, ou (b) reembolso
        integral. Nesse caso o reembolso vale mesmo que o pedido seja feito
        após a data original do passeio.
      </p>

      <h2 className="text-2xl font-bold text-gray-800 mt-8 mb-2">3. Como cancelar</h2>
      <p>
        Entre em contato pelo WhatsApp informando o código da reserva (formato
        NTT-XXXXXX). Em breve, o cancelamento estará disponível também pela
        área &quot;Minhas reservas&quot; no site.
      </p>

      <h2 className="text-2xl font-bold text-gray-800 mt-8 mb-2">4. Locação privativa</h2>
      <p>
        Para locação privativa da escuna, as regras de cancelamento são
        definidas no orçamento personalizado.
      </p>
    </ContentPage>
  );
}
