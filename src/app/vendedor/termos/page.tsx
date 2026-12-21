import type { Metadata } from 'next';
import Logo from '@/components/Logo';
import { SELLER_TERMS_VERSION } from '@/lib/seller-terms';

export const metadata: Metadata = {
  title: 'Termo do Vendedor Parceiro — Nautitour',
  robots: { index: false },
};

/**
 * Termo de uso aceito pelo vendedor terceirizado no cadastro via link de
 * convite (/vendedor/cadastro). O aceite fica registrado em
 * sellers.terms_accepted_at + terms_version (migration 052).
 */
export default function SellerTermsPage() {
  return (
    <div className="min-h-screen bg-[#EFEFED]">
      <header className="bg-white border-b border-[var(--color-charcoal-100)]">
        <div className="mx-auto max-w-2xl px-5 py-4 flex justify-center">
          <Logo variant="charcoal" />
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-8">
        <article className="rounded-[28px] bg-white p-6 sm:p-8 space-y-6 text-sm leading-relaxed text-[var(--color-charcoal-700)]">
          <header className="space-y-1">
            <h1 className="text-xl font-bold tracking-tight text-[var(--color-charcoal-900)]">
              Termo do Vendedor Parceiro
            </h1>
            <p className="text-xs text-[var(--color-charcoal-400)]">
              Versão de {SELLER_TERMS_VERSION.split('-').reverse().join('/')} ·
              Nautitour — Armação dos Búzios/RJ
            </p>
          </header>

          <p>
            Este termo regula a relação entre a <strong>Nautitour</strong>{' '}
            (&quot;Empresa&quot;) e a pessoa que cria conta de vendedor
            parceiro pelo link de convite (&quot;Vendedor&quot;). Ao marcar
            &quot;Li e aceito&quot; no cadastro, o Vendedor declara que leu,
            entendeu e concorda com tudo o que está abaixo.
          </p>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              1. Natureza da relação — sem vínculo empregatício
            </h2>
            <p>
              O Vendedor atua como <strong>prestador de serviço autônomo e
              terceirizado</strong> de divulgação e venda de passeios da
              Empresa, remunerado exclusivamente por comissão sobre as vendas
              que realizar. Este termo <strong>não cria vínculo empregatício,
              societário ou de representação exclusiva</strong>: não há
              salário, jornada, subordinação, metas obrigatórias nem
              exclusividade. O Vendedor organiza o próprio trabalho, usa seus
              próprios meios e pode encerrar a parceria a qualquer momento, o
              mesmo valendo para a Empresa.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              2. Comissão
            </h2>
            <p>
              A comissão do Vendedor em cada venda é a diferença entre o valor
              total pago pelo cliente e o <strong>valor neto</strong> devido à
              Empresa por passageiro (meia-entrada conta metade do neto),
              conforme configurado na conta do Vendedor e exibido no painel. A
              comissão só se torna devida <strong>após o embarque efetivo do
              cliente</strong> (check-in); reservas canceladas, expiradas ou
              reembolsadas não geram comissão. O acerto é feito pela equipe da
              Empresa pelos canais combinados (PIX na chave cadastrada,
              dinheiro ou outro meio), registrado no painel.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              3. Responsabilidade fiscal e tributária do Vendedor
            </h2>
            <p>
              A comissão é receita própria do Vendedor, recebida na condição de
              autônomo. <strong>É responsabilidade exclusiva do Vendedor</strong>{' '}
              apurar, declarar e recolher todos os tributos e contribuições
              incidentes sobre seus ganhos — incluindo Imposto de Renda,
              contribuição previdenciária (INSS) e, quando aplicável, ISS e a
              emissão de documento fiscal —, bem como manter sua situação
              cadastral regular (CPF/CNPJ/MEI). A Empresa{' '}
              <strong>não é responsável</strong>, perante o Vendedor ou
              terceiros, por obrigações fiscais, previdenciárias ou
              trabalhistas relativas às comissões, e o Vendedor a manterá
              indene de cobranças decorrentes do descumprimento dessas
              obrigações por ele.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              4. Valores recebidos do cliente e prestação de contas
            </h2>
            <p>
              Nas vendas com cobrança online (PIX ou link de pagamento), o
              Vendedor pode reter em mãos, no máximo, o valor da própria
              comissão, salvo autorização expressa do operador para reter
              acima dela — caso em que a diferença fica registrada como{' '}
              <strong>débito do Vendedor com a Empresa</strong>, a ser acertado
              nos prazos combinados. Nas vendas registradas como recebidas em
              mãos, o Vendedor responde pelo repasse do valor neto à Empresa.
              Todos os lançamentos ficam registrados no painel.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              5. Conduta e uso da conta
            </h2>
            <p>
              A conta é pessoal e intransferível. O Vendedor se compromete a
              informar preços, horários e condições corretas ao cliente, a não
              se apresentar como empregado da Empresa e a tratar os dados
              pessoais de clientes apenas para registrar a reserva, conforme a
              LGPD (Lei 13.709/2018). A Empresa pode suspender ou desativar
              contas em caso de uso indevido, fraude ou informação enganosa a
              clientes, sem prejuízo do acerto das comissões já devidas.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-base font-bold text-[var(--color-charcoal-900)]">
              6. Vigência e alterações
            </h2>
            <p>
              Este termo vale enquanto a conta do Vendedor estiver ativa. A
              Empresa pode atualizá-lo, publicando a nova versão nesta página;
              o uso continuado do painel após a atualização vale como
              concordância com a versão vigente.
            </p>
          </section>

          <p className="rounded-xl bg-[var(--color-charcoal-50)] p-4 text-xs text-[var(--color-charcoal-500)] leading-relaxed">
            Este documento é um termo de parceria comercial redigido pela
            própria Empresa e <strong>não constitui aconselhamento
            jurídico</strong>. Recomenda-se que tanto a Empresa quanto o
            Vendedor consultem advogado e/ou contador de confiança sobre seus
            efeitos, em especial os tributários.
          </p>
        </article>

        <p className="mt-6 text-center text-[11px] text-[var(--color-charcoal-400)]">
          Nautitour — passeios de barco em Armação dos Búzios/RJ
        </p>
      </main>
    </div>
  );
}
