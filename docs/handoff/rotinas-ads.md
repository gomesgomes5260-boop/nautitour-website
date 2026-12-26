# Rotinas de anúncios — prompts prontos pra recriar em outra sessão

Quatro tarefas agendadas. Horários em Búzios (America/Sao_Paulo, UTC-3 sem DST).
Cada bloco é o prompt completo que a tarefa envia quando dispara. Antes de criar,
vale ler `docs/handoff/2026-12-11-sessao-ads-adspirer.md` (contexto e IDs).

Ferramentas que a sessão nova precisa ter: Adspirer (Google Ads read/write, Meta read/write,
`get_campaign_performance`, `get_meta_campaign_performance`), Supabase `execute_sql`,
Gmail `send_message`, e o agendador (`create_trigger` / `send_later`).

---

## 1. Quinta-feira 07h — Barco → R$50 (Google Ads)

**Agendamento**: `CRON_TZ=America/Sao_Paulo 0 7 * * 4`
**Prompt**:

```
[Rotina semanal — toda quinta-feira, 07h de Búzios] Garantir o orçamento da campanha de passeio da Escuna (Google Ads, conta 4882012999) para o fim de semana. O dono PRÉ-AUTORIZOU esta mudança recorrente — execute sem pedir nova aprovação, e NÃO faça nenhuma outra alteração além dela.

⚠️ DECISÃO DE 29/out: o reforço de fim de semana deixou de ser R$100 e passou a ser R$50/dia. Motivo: com a estratégia de "maximizar cliques" o R$100 só comprava clique de baixa intenção (CPA foi de R$20 para R$102). A campanha foi migrada para MAXIMIZE_CONVERSIONS em 29/out.

Mudança: garantir que APENAS a campanha abaixo esteja em R$50/dia:
- Passeio de Barco em Búzios (ID 23963920036) → R$50/dia

⛔ NÃO MEXER na Passeio de Lancha em Búzios (ID 23959921655). Ela fica FIXA em R$20/dia (fora do reforço desde 25/out). Se estiver diferente de R$20, apenas AVISE o dono — não altere.

Passos:
1. Carregue a skill google-ads-expert-escuna.
2. Leia o estado atual do Barco (get_campaign_structure, include summary).
3. Se o orçamento do Barco estiver DIFERENTE de R$50/dia (há um "fantasma" que vem alterando para R$20/R$45), ajuste para R$50 via update_campaign; se já estiver em R$50, não mexa. Após a alteração, verifique que a estratégia de lances continua MAXIMIZE_CONVERSIONS (NÃO mais TARGET_SPEND) — se tiver voltado para TARGET_SPEND, AVISE o dono em vez de restaurar sozinho.
4. Confirme que as keywords da Lancha "lancha em búzios" (ID 973329674070), "aluguel de lancha em búzios" (ID 509524103956) e "diária de lancha" (ID 1643669488071) continuam PAUSADAS; não reative.
5. Confirme que o Barco está ENABLED. Se estiver PAUSADO, NÃO reative por conta própria — avise o dono.
6. Envie uma confirmação curta: orçamento do Barco + estratégia + status + confirmação de que a Lancha segue em R$20.

Salvaguardas: se o Adspirer estiver indisponível/past_due, NÃO force nada — apenas relate ao dono e pergunte como proceder.
```

---

## 2. Segunda-feira 15h — reverter Barco + e-mail de resumo (Google Ads)

**Agendamento**: `CRON_TZ=America/Sao_Paulo 0 15 * * 1`
**Prompt**:

```
[Rotina semanal — toda segunda-feira, 15h de Búzios] Reverter o reforço de orçamento de fim de semana na conta Google Ads da Escuna (4882012999) e enviar o resumo por e-mail. O dono PRÉ-AUTORIZOU esta mudança recorrente — execute sem pedir nova aprovação, e NÃO faça nenhuma outra alteração na conta além dela.

Mudança: baixar o orçamento diário APENAS da campanha abaixo de volta para o patamar de semana, R$50/dia (patamar definido pelo dono em 24/out):
- Passeio de Barco em Búzios (ID 23963920036) → R$50/dia

⛔ NÃO MEXER na Passeio de Lancha em Búzios (ID 23959921655). Ela fica FIXA em R$20/dia (fora do reforço desde 25/out). Se estiver diferente de R$20, apenas AVISE o dono no e-mail — não altere.

⚠️ ESTRATÉGIA DE LANCES (decisão de 29/out): o Barco foi migrado de TARGET_SPEND para MAXIMIZE_CONVERSIONS em 29/out. NÃO restaure TARGET_SPEND. Se a estratégia aparecer diferente de MAXIMIZE_CONVERSIONS, apenas AVISE o dono no e-mail — não altere. Também foram adicionadas em 29/out as keywords "escuna" ([passeio de escuna búzios], [escuna búzios], "passeio de escuna em búzios", [escuna estrela búzios]) no ad_group 203316291728 — devem permanecer ativas (nota: as exatas foram removidas por alguém em ~9/nov; só avise, não recrie sem OK).

Passos:
1. Carregue a skill google-ads-expert-escuna.
2. Leia o estado atual do Barco (get_campaign_structure, include summary).
3. Se o orçamento do Barco estiver ACIMA de R$50/dia, baixe para R$50 via update_campaign; se já estiver em R$50 ou menos, NÃO mexa. Registre a estratégia de lances lida (deve ser MAXIMIZE_CONVERSIONS).
4. As keywords da Lancha "lancha em búzios" (ID 973329674070), "aluguel de lancha em búzios" (ID 509524103956) e "diária de lancha" (ID 1643669488071) devem permanecer pausadas — não reative.
5. Puxe o desempenho do fim de semana que passou (quinta a domingo) das DUAS campanhas (Barco e Lancha): gasto, conversões e CPA por campanha + CPA da conta (get_campaign_performance com start_date/end_date explícitos). Se o cache não tiver algum dia, diga "sem dados", não "não gastou".
6. Envie o resumo por e-mail para gomesgomes5260@gmail.com usando o Gmail. Assunto: "Resumo fim de semana — Google Ads Escuna (Barco & Lancha)". No corpo: o desempenho do fim de semana (gasto/conversões/CPA por campanha + CPA da conta), a confirmação de que o Barco está em R$50/dia com MAXIMIZE_CONVERSIONS, o status da Lancha (fixa em R$20), e o fechamento do story de fim de semana do Meta se tiver rodado. Escreva em português, claro e direto. Repita o resumo no chat.

Salvaguardas: se o Adspirer estiver indisponível/past_due, NÃO force a mudança — relate ao dono e, se possível, envie um e-mail avisando que a reversão não pôde ser feita. Se o Gmail não estiver disponível, pelo menos deixe o resumo aqui na conversa.
```

---

## 3. Sexta-feira 10h11 — ligar o Story de fim de semana (Meta)

**Agendamento**: `CRON_TZ=America/Sao_Paulo 11 10 * * 5`
**Prompt**:

```
[Rotina semanal — toda sexta 10h11 de Búzios] LIGAR a campanha de story de fim de semana da Escuna Estrela no Meta (conta 547802447453899), campaign_id 120251965266610239 ("Story Fim de Semana - Sáb e Dom 9h30/12h - WhatsApp Kaline", R$75/dia, arte "Este fim de semana — Saída sáb e dom, 9h30 e 12h, R$60", WhatsApp da Kaline +55 22 99996-3664). Ad set 120251965266720239, ad 120251965267090239. O dono PRÉ-AUTORIZOU em 21/nov este padrão "liga sexta / pausa segunda" — execute sem pedir aprovação e NÃO altere nada além disso.

ANTES de ligar, confira no banco (Supabase projeto hpinfkvfzezuizmeqsfm, tabela tour_schedules, tour slug escuna-publica, datas via timezone 'America/Sao_Paulo') se o sábado e o domingo seguintes têm as saídas de 09:30 e 12:00 com status 'open'. Se algum horário estiver cancelado, esgotado ou diferente (ex.: só 11h30, ou 11h30/14h30), NÃO ligue: avise o Gabriel que a arte não bate com a programação e pergunte se usa outra arte do lote (10a/10b/10c/10d) ou ajusta o banco.

Se bater:
1. update_meta_campaign {campaign_id: "120251965266610239", status: "ACTIVE", ad_account_id: "547802447453899"}. Conjunto e anúncio costumam já estar ACTIVE por baixo; se get_meta_campaign_details (include_hierarchy) mostrar conjunto/anúncio PAUSED, ative-os também, com sleep 32 em background entre cada chamada live do Meta (limite de 1 por 30s).
2. Agende a pausa de segunda 00h17 (send_later one-shot, prompt do item 4 abaixo).
3. Confirme ao Gabriel em português, curto: campanha ligada, orçamento R$75/dia, saídas de sáb/dom conferidas no banco, pausa agendada. Se ele tiver pedido para pular um fim de semana na conversa, respeite e não ligue.

Salvaguardas: se o Adspirer estiver indisponível ou a conta Meta estiver com erro de pagamento, NÃO force; relate ao Gabriel.
```

---

## 4. Segunda-feira 00h17 — pausar o Story + fechamento (Meta)

**Agendamento**: one-shot criado toda sexta pela rotina 3 (`send_later` para a segunda seguinte, `2026-MM-DDT00:17:00[America/Sao_Paulo]`). Se o agendador permitir recorrente: `CRON_TZ=America/Sao_Paulo 17 0 * * 1`.
**Prompt**:

```
[Pausa pré-autorizada pelo Gabriel em 21/nov — padrão "liga sexta / pausa segunda"] PAUSAR a campanha de story de fim de semana da Escuna Estrela no Meta (conta 547802447453899), campaign_id 120251965266610239 ("Story Fim de Semana - Sáb e Dom 9h30/12h - WhatsApp Kaline"). Execute update_meta_campaign {campaign_id: "120251965266610239", status: "PAUSED", ad_account_id: "547802447453899"} sem pedir aprovação e sem alterar nada além disso. Depois, com sleep 32 em background antes de cada chamada live, puxe o gasto/conversas de sexta, sábado e domingo dessa campanha (get_meta_adset_performance com start_date/end_date = cache; get_meta_campaign_details date_preset last_7d = ao vivo, útil porque domingo costuma demorar pra consolidar) e confirme ao Gabriel em português, curto: campanha pausada + resultado do fim de semana (gasto, conversas, custo por conversa) comparado com as rodadas anteriores (21–22/nov R$94,35 / 7 / R$13,48; 27–29/nov R$171,40 / 7 / R$24,49; 11–13/dez R$73,27 / 5 / R$14,65; referência 10/out R$3,48). Se custo por conversa > R$10, lembre a recomendação de trocar por reforço na Foto Pat (120251035924950239) de sexta a segunda. Se o Adspirer estiver indisponível, relate e tente de novo em 10 min.
```

---

## Observações pra quem for criar

- Os valores de orçamento são em BRL inteiros (`budget_amount: 50`, `daily_budget: 75`), nunca centavos.
- Nunca mexer na Lancha, nunca restaurar TARGET_SPEND, nunca deletar nada existente, nunca recriar keyword sem OK.
- O "fantasma" reseta Barco e Lancha pra R$45 toda quinta de manhã e pra R$20 toda segunda. As rotinas só corrigem o Barco; a Lancha é só aviso.
- Nesta sessão antiga (`session_01VEN8PsVc9j4m3yqdwWgS3x`) as 4 tarefas foram DESATIVADAS em 14/dez. Não reativar lá se forem criadas aqui, senão rodam em dobro.
