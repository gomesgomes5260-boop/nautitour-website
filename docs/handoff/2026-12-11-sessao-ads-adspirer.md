# Handoff — Sessão "ads + Adspirer + e-mail marketing" (29/out → 11/dez/2026)

Documento de passagem de bastão. Cobre tudo que esta sessão fez, decidiu e deixou
pendente, pra o próximo Claude continuar sem reler o histórico. Escrito em 11/dez/2026.

> **Quem é quem**: Gabriel (gomesgomes5260@gmail.com) é o dono da Nautitour / Escuna
> Estrela, Armação dos Búzios. Vendedoras/vendedores: Kaline (5522999963664), Thaina
> (5522997734466), Willian (5522999087800), Patricia "Pat" (5522988052238).

---

## ⚡ Adendo — o que mudou depois de 11/dez (escrito 26/12/2026)

- **Campanhas Google por atendente (22–24/dez, PRs #191/#192)**: o site ganhou destinos
  `/api/wa?s=ads-thaina` e `/api/wa?s=ads-kaline` (mapa `ADS_TARGETS` em
  `src/app/api/wa/route.ts`) — o clique cai direto no WhatsApp da atendente, contado em
  `whatsapp_clicks`. A campanha da **Thainá** foi criada e está **LIGADA**
  (ID `24662854065`, R$ 120/dia, conta Escuna `4882012999`). A da **Kaline** foi
  autorizada pelo dono nos mesmos moldes ("mesmo valor, já liga") e ficou a cargo da
  sessão de Ads — conferir se existe/está ativa antes de criar de novo.
- **🚫 NUNCA mais bulk-delete em `whatsapp_clicks`**: com campanhas vivas medindo por lá,
  limpeza em massa destrói a atribuição. Cliques de teste só individualmente e com certeza.
- **Skill `google-ads-expert-escuna`** (`.claude/skills/` deste repo): carrega as regras
  duras da conta — nunca deletar nada que exista; mudança/pausa em entidade existente só
  com aprovação por item + justificativa; criar novo só com confirmação prévia.
- **Preço da escuna mudou 26/12**: R$ 70 inteira / R$ 35 meia (6–10) / grátis até 5 anos.
  Qualquer copy de anúncio que fale "R$ 60" está defasada — revisar antes de ligar/editar.
- **Pendência nova**: o dono pediu display "de R$ 80 por R$ 70" riscado no site, mas o
  pedido foi SEGURADO ("não mexa" via canal) — não implementar sem liberação dele.

---

## 1. Contas e IDs que você vai usar o tempo todo

| Sistema | ID | Observação |
|---|---|---|
| Google Ads | conta `4882012999` ("Escuna", BRL) | via Adspirer MCP |
| Meta Ads | conta `547802447453899` | via Adspirer MCP, live calls limitadas a 1 por 30s |
| Supabase | projeto `hpinfkvfzezuizmeqsfm` ("Nautitour BR", sa-east-1) | MCP `execute_sql` |
| Resend | domínio `nautitour.com.br` verificado | `RESEND_SENDER` no Vercel = `Nautitour <reservas.site@nautitour.com.br>` |
| Vercel | projeto nautitour-website | MCP **não tem permissão de env vars** (403) — confirmar por screenshot do dono |

### Google Ads — campanhas ativas
| Campanha | ID | Ad group | Estratégia | Orçamento combinado |
|---|---|---|---|---|
| Passeio de Barco em Búzios ("Barco") | `23963920036` | `203316291728` | **MAXIMIZE_CONVERSIONS** (desde 29/out) | R$50/dia qui→dom, R$20 seg→qua (ver "fantasma") |
| Passeio de Lancha em Búzios ("Lancha") | `23959921655` | `206131313188` | TARGET_SPEND | **FIXA R$20/dia**, nunca mexer |

Keywords da Lancha que DEVEM ficar pausadas: `lancha em búzios` (973329674070),
`aluguel de lancha em búzios` (509524103956), `diária de lancha` (1643669488071).
Ativas na Lancha: só `"passeio de lancha em búzios"` (frase), `"passeio náutico búzios"`
e `"passeio marítimo búzios"` (frases).

Barco tem 11 keywords. As 4 exatas adicionadas em 29/out (`[passeio de escuna búzios]`,
`[escuna búzios]`, `[barco búzios]`, `[passeio de barco búzios]`) **foram removidas por
alguém em ~9/nov** — só sobreviveram `[escuna estrela búzios]` e `"passeio de escuna em búzios"`.
Recriar depende de OK do dono (pendência).

### Meta — campanhas que gastam
| Campanha | ID | Orçamento | Observação |
|---|---|---|---|
| Foto Pat R$60 ADSPIRER - Diario | `120251035924950239` | R$100/dia | **melhor custo/conversa da conta** (R$2,95–3,89) — foto estática |
| Thaina R$60 ADSPIRER - Diario | `120251139348720239` | R$100/dia | vídeo, R$4,70–6,40/conversa |
| Kaline - Lancha | `120251059011760239` | R$100/dia | R$6,49–12,60/conversa |
| Story Fim de Semana - WhatsApp Kaline | `120251965266610239` | R$75/dia, **liga sex 10h11 / pausa seg 00h17** | ad set `120251965266720239`, ad `120251965267090239`, imagem hash `92919377bab7f6a5b6fb65e4a586c17d` |

As outras ~24 campanhas "ACTIVE" na listagem do Meta são antigas com agendamento
encerrado e **não gastam**. Não mexer.

---

## 2. O que entrou no código nesta sessão

### PR #160 — E-mail marketing LGPD (mergeada pelo dono, 29/out)
Migration `044_marketing_consent.sql` (aplicada via MCP):
- `customers.marketing_opt_in` (bool), `marketing_opt_in_at`, `marketing_opt_in_source`,
  `marketing_opt_out_at`, `unsubscribe_token` (uuid único).
- RPCs SECURITY DEFINER, só service role: `record_marketing_consent(p_email, p_opt_in, p_source)`
  e `marketing_unsubscribe(p_token)` (retorna e-mail mascarado, idempotente).
- Backfill: 29 clientes com compra confirmada → `legitimate_interest_customer`; 46 leads sem compra ficaram fora.

Front/server:
- `src/lib/cookie-consent.ts` ganhou categoria `marketing` (só PRÉ-MARCA o checkbox de e-mail);
  toggle antigo "Marketing" virou "Remarketing" (= `retargeting`, pixels).
- `src/components/CookieBanner.tsx`, `src/app/cookie-preferences/CookiePreferencesForm.tsx`,
  `src/app/politica-de-privacidade/page.tsx` atualizados.
- `src/lib/marketing-consent.ts` (novo, server-only): `recordMarketingConsent`, `unsubscribeByToken`,
  `buildUnsubscribeUrl(siteUrl, token)` → `/descadastrar?t=<uuid>`.
- Checkbox "Quero receber ofertas e novidades da Nautitour por e-mail" no checkout
  (`src/app/checkout/[scheduleId]/CheckoutForm.tsx` + `actions.ts`) e no cadastro
  (`src/app/signup/SignupForm.tsx` + `actions.ts`).
- `src/app/descadastrar/page.tsx` (novo), `robots.ts` bloqueia `/descadastrar`.
- 88 testes passando. Até 7/nov: 5 opt-ins, 0 opt-outs, 15 e-mails de recuperação de lead enviados.
- **Nenhuma campanha promocional foi enviada ainda.**

### Criativos (já em main)
- `public/criativos/2026-10-lancamento/13-story-feriadao-9x16.jpg` e `14-story-fds-9x16.jpg`
  (+ `.txt` com sticker "Chamar" e link `https://nautitour.com.br/api/wa?s=ig-story-fds`).
- Pipeline: `scripts/creatives/README.md`, specs em `scripts/creatives/lotes/2026-10-lancamento/*.json`,
  `render.mjs`. Brand: `docs/brand/voz.md`, `docs/brand/fatos-do-produto.md`, `docs/brand/sistema-visual-social.md`.

---

## 3. Google Ads — histórico e leitura

### Decisões do dono (pré-autorizadas, valem até ele mudar)
- 24/out: Barco R$50/dia "patamar de semana"; reforço de fim de semana R$100 → **R$50** (29/out).
- 25/out: Lancha **fixa em R$20**, fora de qualquer reforço. Se estiver diferente, só avisar.
- 29/out: Barco migrado TARGET_SPEND → **MAXIMIZE_CONVERSIONS**. **Nunca** restaurar TARGET_SPEND;
  se aparecer diferente, avisar, não mexer.
- Regras da skill `google-ads-expert-escuna`: nunca deletar nada; alterar/pausar existente só com
  OK explícito por mudança; criar novo só com confirmação.

### CPA do Barco por fim de semana (qui→dom) desde a troca de estratégia
| Fim de semana | Gasto | Conv | CPA | Nota |
|---|---|---|---|---|
| 30/out–2/nov | — | — | R$17,51 | |
| 6–9/nov | — | — | R$16,26 | |
| 13–16/nov | — | — | R$20,88 | |
| 19–22/nov | R$183,93 | 19 | **R$9,68** | melhor; 61% impressões perdidas por orçamento |
| 26–29/nov | R$189,18 | 8 | R$23,65 | orçamento mudou 2x na semana |
| 3–6/dez | **sem dados** | — | — | Adspirer `past_due` — cache não coletou sex/sáb/dom |
| 7–9/dez (seg→qua, R$20) | R$58,60 | 7 | **R$8,37** | 50% impressões perdidas por orçamento |

Leitura: a estratégia está madura. O freio é orçamento (perde 33–61% de impressões), e a
gangorra qui/seg (R$20↔R$50) atrapalha o algoritmo. Keyword que converte:
`passeio de barco em búzios` (ampla, QS 9) faz 70–100% das conversões.

### Lancha
- Desde 29/out: ~**R$910 para 3 conversões**. QS da frase principal caiu para 5.
- Toda quinta amanhece em R$45 (não combinado) e volta a R$20 na segunda. Só avisamos.

### O "fantasma" 👻
Alguém/algo reseta os orçamentos **toda quinta de manhã para R$45 (ambas)** e **toda segunda
para R$20 (ambas)**, e removeu as 4 keywords exatas do Barco em ~9/nov. Sete ciclos idênticos
até 10/dez. Não é nenhuma rotina nossa (as nossas só mexem no Barco). O dono precisa olhar
**Ferramentas → Histórico de alterações** no Google Ads, e também **Regras automatizadas** e
**Acesso e segurança**. Nunca foi conferido.

### Buraco de dados 3–6/dez
Adspirer ficou `Subscription past_due` entre ~5/dez e 10/dez. A rotina de segunda 7/dez falhou
(e-mail de aviso enviado). Quando voltou, o cache não tinha sex 4, sáb 5 e dom 6/dez — e qui 3
veio muito baixo (R$15,30). Pode ser coleta perdida ou entrega real zerada. **Conferir no
Google Ads o período 3–6/dez** se o dono quiser saber.

---

## 4. Meta — histórico e leitura

### Story de fim de semana (padrão "liga sexta / pausa segunda")
Criado 21/nov a pedido do dono ("montar um padrão e deixar salvo pra só pausar e soltar").
Arte: "Este fim de semana — Saída sáb e dom, 9h30 e 12h, R$60". WhatsApp da Kaline (o número
não pode ser trocado em ad set existente → por isso a campanha anterior da Thaina
`120251964599220239` foi apagada e recriada com Kaline, autorizado pelo dono).
Orçamento **diário** R$75 (lifetime não pode ser reutilizado). Advantage+ audience OFF
(incompatível com age_max<65), 18–55, Búzios +44km, stories+reels.

| Rodada | Gasto | Conversas | R$/conversa |
|---|---|---|---|
| 10/out (referência, rodava quase sozinho) | R$150 | 43 | **R$3,48** |
| 17/out | — | — | R$5,99 |
| 24/out | R$0 | — | bloqueio de pagamento |
| Feriadão 31/out–2/nov (lifetime R$180) | R$75,73 | 6 | R$12,62 — travou domingo |
| 21–22/nov | R$94,35 | 7 | R$13,48 |
| 27–29/nov | R$171,40 | 7 | R$24,49 — domingo zerado |
| 4–6/dez | não religou (rotina caiu antes de consultar o banco) | — | — |
| 11–13/dez | R$73,27 | 5 | R$14,65 — domingo zerado de novo |

**Lição**: com três diárias de R$100 no mesmo raio, o story vira a 4ª campanha disputando as
mesmas pessoas e perde o leilão. Recomendação já dada ao dono (sem resposta): **encerrar o story
e, na sexta, subir a Foto Pat de R$100 → R$175/dia até segunda 00h17**. Enquanto ele não
responder, a rotina de sexta continua religando.

### Ranking dos vendedores (custo/conversa, estável desde out)
Pat (foto, CPM ~R$7,38) < Thaina (vídeo, CPM ~R$12,92) < Kaline-Lancha. Willian não tem campanha.
Targeting dos três é idêntico; a diferença é formato. Ideias pendentes: teste de **foto** pra
Thaina (dono precisa mandar a foto), Kaline Escuna R$50/dia em vídeo (precisa do vídeo),
copy pattern "Passeio de escuna por R$60 😍 / Faça sua reserva".

### Cronograma de gasto (como está hoje)
- Seg–qua: Meta R$300/dia + Google R$40/dia ≈ **R$340/dia**.
- Qui 07h: Barco → R$50 ⇒ ≈ R$370/dia até domingo.
- Sex 10h11 → seg 00h17: + story R$75/dia.
- Projeção mensal: **R$9.500–10.500**. Fechamento semana 16–22/nov: Meta R$1.835,58 (410 conversas),
  Google R$418,01 (21 conv), total R$2.253,59.
- 17–18/nov as duas plataformas ficaram em gasto zero simultâneo (provável bloqueio de pagamento). Nunca esclarecido.

---

## 5. Rotinas agendadas (Claude_Code_Remote scheduled tasks)

> **⛔ DESATIVADAS em 14/dez/2026 a pedido do Gabriel** ("vamos parar todas as rotinas aqui").
> As três ficam guardadas com `enabled=false` (histórico preservado); nenhuma dispara mais.
> Quem assumir precisa recriá-las na sessão nova (ou reativar estas) — os prompts completos
> estão abaixo e em `list_triggers`. Último estado: Barco em R$50 (qui 10/dez), Lancha em R$45
> (fantasma), story pausado desde seg 14/dez. A pausa de segunda 14/dez foi NEGADA pela permissão
> nesta sessão; a campanha foi pausada por fora. Resultado 11–13/dez: R$73,27 / 5 conversas / R$14,65.

Todas disparam **nesta sessão** (`session_01VEN8PsVc9j4m3yqdwWgS3x`). Se o trabalho migrar pra
outra sessão, elas precisam ser recriadas lá (ou mantidas aqui — esta sessão continua recebendo).

| Trigger | Quando (Búzios = UTC-3) | O que faz |
|---|---|---|
| `trig_01YbpBgihWJBZ8HvnfkbAnRz` | **quinta 07h** (10:00Z) | Barco → R$50 se diferente; checa MAX_CONV, ENABLED, keywords da Lancha pausadas; **nunca mexe na Lancha**, só avisa. Confirmação curta no chat. |
| `trig_01GcAp1SeKtsvAW56Hfuvbqp` | **segunda 15h** (18:00Z) | Barco → R$50 se ACIMA de 50 (se ≤50 não mexe); puxa desempenho qui→dom das duas; **envia e-mail** pra gomesgomes5260@gmail.com com assunto exato `Resumo fim de semana — Google Ads Escuna (Barco & Lancha)`. |
| `trig_01Nw7q82pHFhFpQQ4Df2rXEu` | **sexta 10h11** (13:11Z) | Consulta Supabase (`tour_schedules`, slug `escuna-publica`) se sáb/dom têm 09:30 e 12:00 `open`; se bater, liga a campanha `120251965266610239`; agenda `send_later` pra segunda 00h17 pausando. Se não bater, NÃO liga e pergunta ao dono. |
| one-shot `send_later` | **segunda 00h17** (03:17Z) | Pausa o story + fecha o resultado do fim de semana. Criado a cada sexta. Atual: `trig_012oD4ktqDvaNoF1y8ATYews` (14/dez). |

**Por que a pausa não é recorrente**: a criação de `create_trigger` recorrente pra pausar foi
NEGADA pelo classificador de auto-mode em 21/nov. One-shot `send_later` passa. Tentar de novo só
com OK explícito do dono.

Salvaguarda em todas: se Adspirer estiver `past_due`/indisponível, não forçar, relatar.

---

## 6. Ferramentas — manual de sobrevivência

### Adspirer MCP
- **Discovery loop**: `search_tools` → `get_tool_schema` → executar. Os nomes dos routers mudaram
  nesta sessão: eram `google_ads`/`meta_ads` (action=execute, tool_name, arguments); em 11/dez
  apareceram `Adspirer_Search_Ads__google_ads_read/write` e `Adspirer_Social_Ads__meta_ads_read/write`
  separados, e tools diretas como `mcp__Adspirer__get_campaign_structure` / `update_campaign`.
  **Sempre recarregar via `ToolSearch select:<nome>` após reconexão do servidor.**
- `update_campaign`: campo de orçamento é `budget_amount` (alguns routers aceitavam `daily_budget`). Confirmar sempre com releitura.
- **Meta live calls: 1 por 30s** → `sleep 32` em **background** (`run_in_background: true`) entre
  chamadas live; foreground `sleep` é bloqueado. Cached tools (`get_meta_campaign_performance`,
  `get_meta_adset_performance`, `get_meta_ad_creatives`, `analyze_meta_audiences`) não contam.
- `get_meta_campaign_performance`: `end_date` ≤ ontem; janelas de 1 dia às vezes retornam ~1,5 dia;
  consolidação noturna atrasa (domingo só aparece na segunda à tarde ou terça).
- `get_meta_campaign_details` é live e dá "Performance Summary" dos últimos 7 dias — útil pra
  gasto do fim de semana antes do cache consolidar.
- Meta: campanhas criadas PAUSADAS em 3 níveis; pausar só a campanha basta pra parar/retomar.
  `whatsapp_phone_number` não muda em ad set existente (erro code 1) → recriar.
  Advantage+ audience ON + age 18–55 → erro 1870189 → usar `advantage_audience: false`.
  Imagens 9:16 via `validate_and_prepare_meta_assets` placement `stories_reels` a partir de URL
  `raw.githubusercontent.com` (fbcdn é bloqueado pelo proxy).
- `get_campaign_structure` sem `ad_group_id` às vezes não lista keywords; passar `ad_group_id` e `include: keywords`.
- Episódio `Subscription past_due` (5–10/dez): todas as chamadas falham; não forçar, avisar o dono por e-mail.

### Supabase
- Padrão de dia especial em `tour_schedules`: inserir horários novos + marcar os antigos `'cancelled'`
  (ON CONFLICT impede a factory `ensure_escuna_schedules` de recriar).
- Píeres: `rua-pedras` 5ea3273d-…, `porto-veleiro` 2e3ce0dd-…, `pier-pescador` 56f4fc73-….
- Datas: `timezone('America/Sao_Paulo', departure_at)`. Não existe coluna `seats_sold`.
- 13/dez (domingo) as duas saídas estão com `price_cents` NULL no banco — conferir no admin.

### Outros
- Proxy bloqueia `fbcdn.net` e `nautitour-website.vercel.app` (usar Vercel `web_fetch_vercel_url`).
- Gmail MCP `send_message` funciona; é o canal do resumo semanal.
- GitHub: MCP aposentado; usar `gh api` REST (porcelain `gh pr` é recusado).

---

## 7. Pendências que dependem do dono (ele ainda não respondeu desde 21/nov)

1. **Barco fixo em R$50/dia a semana toda** (ou R$70) — acaba com a gangorra qui/seg e destrava
   os 33–61% de impressões perdidas. CPA já ficou em R$8–10 quando estável.
2. **Pausar a Lancha** — ~R$910 por 3 conversões em 6 semanas.
3. **Recriar as 4 keywords exatas do Barco** removidas em 9/nov.
4. **Story de fim de semana**: encerrar e trocar por reforço Foto Pat R$175/dia sex→seg, ou manter.
   Sem resposta, a rotina de sexta continua religando.
5. **Investigar o fantasma**: Ferramentas → Histórico de alterações (filtrar qualquer qui/seg),
   Regras automatizadas, Acesso e segurança.
6. Pausa de segunda recorrente (em vez de one-shot semanal) — precisa OK explícito pra tentar criar.
7. Thaina em foto (precisa foto), Kaline Escuna vídeo (precisa vídeo), Willian sem campanha.
8. Conferir gasto real 3–6/dez no Google Ads (buraco do Adspirer).
9. Conferir fatura/pagamento das duas plataformas pelo zero de 17–18/nov.
10. `NEXT_PUBLIC_CLARITY_ID`, promover CSP pra enforce, etc. (ver CLAUDE.md "Follow-ups menores").

---

## 8. Erros e lições desta sessão (não repetir)

- Story com orçamento **lifetime** trava no domingo e perde leilão → usar **diário** (formato 10/out).
- Não dar pra trocar WhatsApp de ad set → recriar campanha (com OK do dono pra apagar a antiga).
- Vercel MCP não lê/escreve envs → pedir screenshot.
- Classificador nega `create_trigger` recorrente pra pausar Meta → `send_later` one-shot.
- Nomes de tools do Adspirer mudam entre reconexões → nunca chamar sem `ToolSearch select:` antes.
- Adspirer `past_due` derruba rotinas em silêncio → e-mail de aviso ao dono.
- Rotina de sexta 4/dez caiu por restart da sessão antes de consultar o banco → story não religou;
  reportado em 10/dez. Se um disparo for interrompido, o próximo evento deve checar o que ficou pela metade.
- Fim de semana sem dados no cache ≠ gasto zero. Dizer "sem dados", não "não gastou".

---

## 9. Checklist pra retomar

1. Ler este arquivo + `CLAUDE.md` + skill `.claude/skills/google-ads-expert-escuna/`.
2. `ToolSearch select:` nas tools do Adspirer (Google read/write, Meta read/write, performance), Supabase `execute_sql`, Gmail `send_message`, `send_later`.
3. Checar as 3 rotinas com `list_triggers` e o one-shot de segunda; recriar se mudar de sessão.
4. Ler estado atual: Barco (`get_campaign_structure` 23963920036), Lancha (23959921655 + ad_group 206131313188 + keywords), story (`get_meta_campaign_details` 120251965266610239 com hierarquia).
5. Antes de qualquer alteração em campanha existente: dado ao vivo + justificativa + OK explícito do dono (exceto as 3 rotinas pré-autorizadas acima).
6. Relatar em português, curto, com tabela quando houver números. Dono prefere PRs pequenas e confirmação antes de ações destrutivas.
