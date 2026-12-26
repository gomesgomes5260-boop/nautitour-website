# CLAUDE.md — Guia rápido pro próximo chat

Onboarding pra retomar o projeto Nautitour sem precisar reler todo histórico. Última atualização: **10/jul/2026**.

## TL;DR

- **📣 ADS / ADSPIRER / ROTINAS (29/out → 11/dez)**: handoff completo em `docs/handoff/2026-12-11-sessao-ads-adspirer.md` — contas e IDs (Google `4882012999`, Meta `547802447453899`), campanhas Barco/Lancha + 3 diárias Meta + Story FDS, as 3 rotinas agendadas (qui 07h Barco→R$50, seg 15h revert+e-mail, sex 10h11 liga story) e o one-shot de pausa de segunda, histórico de CPA, o "fantasma" que reseta orçamentos toda qui/seg, quirks do Adspirer (rate limit 30s, past_due, nomes de tools mudam) e as pendências que aguardam OK do dono. **Leia antes de tocar em qualquer campanha** — inclusive o **Adendo 26/12** no topo do doc: campanhas Google por atendente (`ads-thaina` LIGADA, R$120/dia; `ads-kaline` com a sessão de Ads), regra **nunca bulk-delete em `whatsapp_clicks`**, skill `google-ads-expert-escuna` (regras duras da conta), preço da escuna **R$ 70** desde 26/12 (copy com R$ 60 está defasada) e o riscado "de R$ 80 por R$ 70" no site SEGURADO aguardando o dono.

- **🔀 FUSÃO CONCLUÍDA (10/jul, PRs #88–#94)**: o painel externo `nautitour-reservas` (webreservas.xyz, Next 14 + Prisma + NextAuth) foi absorvido por este projeto. Sync via API morto; ticket/QR interno (`/ticket/[code]`, QR = `booking_code`); vendedores/agências (tabela `sellers` + RLS), painel `/vendedor` com reserva manual, check-in QR em `/admin/scan`, payout de comissão via EFÍ (`/admin/comissoes`) e lembrete D-1 via Vercel Cron. Detalhes na seção "Fusão nautitour-reservas".

- Site de reservas de **passeios de barco em Armação dos Búzios** vendendo em produção
- **Stack**: Next.js 16 + React 19 + Tailwind v4 + Supabase (Postgres, `sa-east-1` desde 18/jul) + Pagar.me v5 + Resend + Vitest (22 testes) + GitHub Actions CI
- **Modo Pagar.me `live`** desde 11/maio. PIX funcionando em produção desde o go-live. **Cartão só passou a funcionar em 12/ago** (antes falhava 100% com `validation_error | billing | "value" is required`): a antifraude da Stone exige `billing_address` no pedido de cartão, e nós não enviávamos nenhum endereço. Fix: checkout de cartão coleta CEP+número (autofill ViaCEP) e envia `credit_card.card.billing_address`. Recusas de cartão agora viram `booking_event` (`payment_failed`) — antes o caminho síncrono do cartão não logava nada.
- **Brand visual**: charcoal (`#404040`) + red (`#C00010`), Fraunces serif + Montserrat sans + JetBrains Mono. Logo PNG em `public/brand/`. **Escuna Estrela** (marca do passeio, fala no social): logos em `public/brand/escuna-estrela/`; sobre fundo petróleo usar `logo-horizontal-cor-petroleo.svg` (ESCUNA em branco), sobre kraft a `logo-horizontal-cor.svg` — regra em `docs/brand/arquitetura-de-marca.md`.
- **Pacote admin 05/ago (migration 040)**: dashboard com filtro de datas + KPIs expansíveis em gráfico + auto-refresh; exports .xlsx (exceljs) e impressão/PDF (print CSS, sidebar `print:hidden`) em dashboard/reservas/financeiro/vendedor; Reservas e Requerimentos com filtro escuna×lancha; Requerimentos com cotação manual, nº de WhatsApp direcionado (`wa_number` via rodízio) e histórico de status (`inquiry_events`); detalhe do vendedor com relatório de vendas/comissões; Comissões com busca + comprovante (bucket privado `commission-receipts`, `seller_payouts.receipt_path`); lista de embarque compacta no print.
- **Rebrand visual 100% completo** (customer-facing + admin). Tier 3 backend 5/5 (captcha, Sentry, CSP, refund parcial, paginação). DB advisor 100% limpo (migration 021). Componentes compartilhados: `KpiCard`, `Pagination`, `WhatsAppFab`, `PhotoGallery`, `CookieBanner`.
- **Schedule da escuna**: sáb/dom 09:30+12:00, seg-sex 11:30, capacidade 120, 2h30 de duração
- **Píeres de embarque**: 3 opções, Rua das Pedras default sem taxa, Porto Veleiro e Pescador R$ 10/pax presencial
- **Lancha privativa SEM checkout online** (decisão 05/ago): o cliente escolhe data/hora no calendário e cai no WhatsApp (`/api/wa?s=lancha-data&dt=...`) pra consultar disponibilidade; pagamento na loja. Checkout 404 pra `tour_type='private'` (+ guard na action). Reserva entra MANUAL pelo `/vendedor` — RPC `seller_create_booking` aceita private desde a migration 037 (preço fixo do slot, saída vira sold_out)
- **WhatsApp**: RODÍZIO entre os 5 números da equipe (Kaline 5522999963664, Thaina 5522997734466, Willian 5522999087800, Patricia 5522988052238, Gabriel/loja 5522992467880 — entrou 22/dez quando ganhou WhatsApp via OpenWA) em `src/lib/whatsapp.ts` — sorteio a cada clique via `/api/wa` (decisão 05/ago; o antigo canônico 5522992467880 não tinha WhatsApp). Override: env `NEXT_PUBLIC_WHATSAPP_NUMBERS` (lista CSV). FAB global aparece em todas customer-facing pages (esconde em `/admin`, `/checkout`, `/reserva`)
- **LGPD compliant**: cookie consent banner gating GA4 + Microsoft Clarity (consent.analytics). Lead recapture infrastructure pronta (PR #68), envio aguarda Resend domain (PR-Final)
- **E-mail marketing (29/out, migration 044)**: opt-in por CLIENTE em `customers.marketing_opt_in` (+ `_at`, `_source`, `marketing_opt_out_at`, `unsubscribe_token`), coletado por checkbox no checkout e no cadastro (RPC `record_marketing_consent`, só service role via `src/lib/marketing-consent.ts`). Descadastro em 1 clique em `/descadastrar?t=<uuid>` (RPC `marketing_unsubscribe`, idempotente) — `buildUnsubscribeUrl()` pro rodapé de todo e-mail promocional. Banner de cookies ganhou a categoria `marketing` (e-mails) que só PRÉ-MARCA o checkbox; o toggle antigo "Marketing" virou "Remarketing" (= `retargeting`, pixels). Backfill: 29 clientes com compra entraram como `legitimate_interest_customer`; leads sem compra ficam fora. Domínio `nautitour.com.br` VERIFICADO no Resend e `RESEND_SENDER` no Vercel já é `Nautitour <reservas.site@nautitour.com.br>` (desde 06/ago) — entrega pra qualquer destinatário; o MCP do Vercel não tem permissão de ler/escrever envs, confirmar por screenshot. Nenhuma campanha promocional enviada ainda.
- **Galeria de fotos**: `PhotoGallery` em home + 3 tour pages com lightbox custom. Desde 12/ago as galerias vêm do banco por TAG (`site_image_tags`, migration 043): admin tagueia a foto com `galeria-home`/`galeria-escuna`/`galeria-lancha`/`galeria-locacao` em `/admin/imagens` e ela entra na galeria da página (ordem = ordem de tagueamento). Loader `src/lib/gallery.ts` (`getGalleryPhotos(tag, fallback)`); os arrays estáticos de `src/lib/photo-gallery.ts` viraram FALLBACK (não deletar `/public/images/photos`). Tags livres (lancha, escuna, bar, drone-*) organizam a biblioteca; sugestões em `src/lib/image-tags.ts`. galeria-lancha começou só com as 2 fotos reais de lancha (`misc/seq-0002*`) — o dono tagueia mais.

## ⚠️ Erros que cometi e não devem repetir

1. **Cidade é Armação dos Búzios**, não Maragogi nem Arraial do Cabo. Já corrigi no front + e-mail mas se ver alguma string solta, troca.
2. **`public/_design/`** (com underscore) é **403 no Vercel** porque prefixo `_` é reservado. Use `public/design-docs/` se precisar hostear HTMLs.
3. **Lucide-react v1.8.0** (antiga) — sem ícones de marca (Facebook/Instagram/YouTube). Usar SVG inline pra essas. Upgrade pendente.
4. **Tailwind v4 + reset global** (`* { margin: 0; padding: 0 }`) brigam com classes. Já removi do `globals.css`. Tailwind preflight resolve.
5. **Timezone**: Búzios é **UTC-3 sem DST** (desde 2019). Helpers em `src/components/DateScheduleSelector.tsx` (`brtMidnight`, `dayKey`) usam isso.
6. **`useSyncExternalStore` exige snapshot referencialmente estável** (PR #70 — site quebrou em produção). Se `getSnapshot()` retornar objeto novo via `JSON.parse()` a cada call, React detecta mudança infinita → loop de re-render → crash. Solução padrão: cache module-level comparando raw string. Ver `src/lib/cookie-consent.ts`.
7. **`react-hooks/set-state-in-effect` (ESLint 9 + Next 16)** flagueia `setState` direto dentro de `useEffect` que lê de fonte externa. Use `useSyncExternalStore` (pattern oficial) — mas cuidado com #6 acima.
8. **Lightbox/modal com filhos full-screen** + `stopPropagation` causa bug de stacking (PR #72). Pattern correto: container com dimensões fixas em vw/vh, overlay com `e.target === e.currentTarget` pra fechar, controles com `z-10`.

## 🎯 Como navegar o repo

```
nautitour-website/
├── src/
│   ├── app/                      # Next.js App Router
│   │   ├── admin/                # Painel (sidebar dark, gate via isAdminUser)
│   │   │   ├── overview/         # Dashboard com KPIs + saídas hoje + receita 14d + atividade
│   │   │   ├── reservas/         # CRUD reservas + export CSV (mostra vendedor/sinal/pickup)
│   │   │   ├── manifesto/        # Calendário mensal + detalhe por saída (edit/delete/pier/check-in)
│   │   │   ├── scan/             # 🆕 Check-in QR (html5-qrcode + código manual) → dispara payout
│   │   │   ├── vendedores/       # 🆕 CRUD vendedores/agências (cria conta auth + sellers)
│   │   │   ├── comissoes/        # 🆕 Payouts PIX EFÍ (sent/pending/failed + retry)
│   │   │   ├── inquiries/        # Leads de lancha privativa
│   │   │   ├── clientes/         # CRM-light
│   │   │   ├── financeiro/       # Receita / refunds
│   │   │   └── config/           # Templates + admins + pricing
│   │   ├── vendedor/             # 🆕 Painel do vendedor (gate getSellerForUser, client USER-SCOPED — RLS isola)
│   │   │   └── reservas/         # listagem + nova (RPC seller_create_booking) + detalhe
│   │   ├── ticket/[code]/        # 🆕 Ticket público de embarque (QR = booking_code, sem PII)
│   │   ├── checkout/[scheduleId]/
│   │   ├── reserva/[code]/       # Página pós-booking
│   │   ├── passeio-escuna/       # Calendário interativo
│   │   ├── passeio-lancha/       # Idem + inquiry WhatsApp
│   │   ├── locacao-escuna/       # Form de lead
│   │   ├── login | signup | esqueci-senha | minha-conta | minhas-reservas
│   │   └── api/
│   │       ├── webhooks/pagarme/ # Webhook de pagamento
│   │       ├── cron/reminders/   # 🆕 Lembrete D-1 (Vercel Cron + Bearer CRON_SECRET)
│   │       ├── auth/signout/
│   │       └── monitoring/       # Sentry tunnel (CSP-friendly)
│   ├── components/
│   │   ├── HeaderClient.tsx      # Top bar red + nav charcoal
│   │   ├── Footer.tsx            # Bg charcoal-900, logo white
│   │   ├── Logo.tsx              # next/image do PNG
│   │   ├── Container.tsx         # Wrapper padding consistente
│   │   ├── HeroSection.tsx       # Home hero full-bleed
│   │   ├── DateScheduleSelector.tsx  # Calendário mensal pra escolha de data
│   │   ├── AdminSidebar.tsx      # Sidebar dark do admin
│   │   ├── KpiCard.tsx           # KPI card canônico (Icon + label + value + sub) — usado em overview/financeiro/clientes
│   │   ├── Pagination.tsx        # Paginação reusável com buildHref callback — usada em /admin/clientes
│   │   ├── WhatsAppFab.tsx       # Balão flutuante global de WhatsApp (esconde em /admin /checkout /reserva)
│   │   └── ... (TurnstileWidget, etc)
│   └── lib/
│       ├── supabase/{server,admin,client}.ts
│       ├── supabase/database.types.ts  # gerado via MCP
│       ├── pagarme/{client,config,tokenize}.ts
│       ├── email.ts + email-flow.ts
│       ├── email-templates/
│       │   ├── booking-confirmation.ts
│       │   └── schedule-changed.ts
│       ├── piers.ts              # helpers de formatação de taxa
│       ├── format-duration.ts    # "150 → 2h30"
│       ├── rate-limit.ts         # Upstash
│       ├── turnstile.ts          # Cloudflare
│       ├── sentry-scrub.ts       # PII scrub
│       ├── whatsapp.ts           # WHATSAPP_NUMBER + buildWaUrl(text) — canônico
│       ├── admin.ts              # isAdminUser / isOwnerUser (NÃO adicionar callers de seller aqui)
│       ├── staff.ts              # 🆕 getSellerForUser / getUserRole (owner>admin>agency>seller)
│       ├── seller-payout.ts      # 🆕 registra comissão no 1º check-in (claim atômico) + markPayoutPaid manual
│       └── seller-payout-calc.ts # 🆕 fórmula de comissão em CENTAVOS (testada)
├── public/
│   ├── brand/                    # logo-charcoal.png + logo-white.png (só os usados)
│   └── images/photos/            # escuna/, ilhas/, aerea/, misc/ (só fotos referenciadas; originais no Google Drive / bucket site-images)
├── design/                       # Material interno (não vai pra produção)
│   ├── brand-guide/              # PNGs oficiais do cliente (CANÔNICO — não apagar)
│   └── research/                 # HTMLs gerados durante UI/UX
│   # (inspirations/ e icons/coolicons/ removidos na faxina 17/jul — histórico git)
├── db/migrations/                # SQL files (rastreamento, aplicação via MCP)
│   ├── 017_escuna_schedule_factory.sql
│   ├── 018_embarkation_piers.sql
│   ├── 019_schedule_edit_delete_rpcs.sql
│   └── 020_templates_crud_and_create_schedule.sql
├── scripts/
│   └── extract-logo-variants.mjs # Chroma key pra extrair logo do brand guide
└── STATUS.md                     # Estado atual + histórico de tiers
```

## 🔑 Decisões técnicas chave

### Banco (Supabase project `hpinfkvfzezuizmeqsfm` = "Nautitour BR", **sa-east-1**)
- **Migração de região executada 18/jul/2026** (100% via MCP/API — schema replicado pelas 45 entradas de `supabase_migrations.schema_migrations`, dados via `json_agg`→`json_populate_recordset`, auth preservando hash de senha, 1100 fotos do bucket `site-images` recopiadas). O projeto antigo `uydvnjcqrfjacwburvuo` ("Nutitour", us-west-2) fica **pausado ~1 semana como rollback** e depois é aposentado.
- **RLS habilitado** em todas tabelas. Public reads: `tours`, `tour_schedules`, `embarkation_piers`
- **Soft-hold**: `bookings.expires_at` + `pg_cron` cancela pending_payment expirado
- **Schedule factory**: `ensure_escuna_schedules(N)` roda 06:00 UTC, mantém 90 dias à frente
- **Idempotência email**: RPC `confirm_booking_payment_v2` retorna boolean — só envia e-mail se foi a primeira confirmação
- **Pier default**: trigger `tg_set_default_embarkation_pier` preenche `rua-pedras` se NULL
- **Booking events**: log de tudo (`payment_paid`, `pier_changed`, `schedule_changed`, etc) em `booking_events.kind`
- **Admin gate**: tabela `admins` + helper `is_admin(uuid)`. Trigger auto-promove `gomesgomes5260@gmail.com` a owner

### Frontend
- **Tailwind v4 CSS-first** — tokens em `src/app/globals.css` via `@theme` block
- **Fontes via next/font/google** em `src/app/layout.tsx` (Fraunces + Montserrat + JetBrains Mono + legacy aliases)
- **Server Components** padrão; client components só onde precisa interatividade (modals, forms, calendar)
- **`Container` component** garante padding consistente (`px-6 sm:px-8 md:px-10 lg:px-12`) — use sempre
- **Tipografia fluida** via `clamp(min, vw, max)` inline `style` — evita pulos no breakpoint

### Server actions / RPCs
- **Auth gate em toda action admin**: `requireAdmin()` ou `isAdminUser(user.id)`
- **`'use server'` actions** chamam RPCs Supabase (não SQL direto) — RPC tem guard de admin redundante
- **Captcha + rate limit** em actions de criação (`createBookingAction`, `createInquiryAction`, auth/payment)

### Pagar.me
- **Modo `live`** em produção. `PAGARME_ALLOWED_EMAILS` setado mas ignorado em live (era pra allowlist em dev)
- **Idempotency key** com hash do `card_token` evita duplicação em retentativas
- **PIX `expiresInSeconds: 600`** alinhado ao soft-hold de 10min
- **Webhook** valida basic auth + chama `confirm_booking_payment_v2`

### Notificações — SÓ Email (Resend)
- **Decisão 17/jul: e-mail é o ÚNICO canal ativo de notificação.** Os canais SMS/Comtele (PRs #106-#108) e WhatsApp Cloud API (PR #104) foram **REMOVIDOS do código** pra simplificar — recuperáveis no histórico git dessas PRs se um dia voltarem (migrations 032/033 documentam o vai-e-volta da coluna `reminder_sms_sent_at`).
- **Email/Resend**: sender atual `Nautitour <onboarding@resend.dev>` (free tier — só entrega pra emails da conta Resend). **Pendente** trocar pra domínio próprio (PR-Final, aguarda DNS). 5 templates em `src/lib/email-templates/` (confirmation/changed/reminder/cancelled ×2), rebrandados PR #103 (logo branca + verde/azul/vermelho por categoria). Fluxos pulam placeholder `.invalid` (venda de vendedor sem e-mail).

## 🛠️ Como rodar

```bash
npm install
npm run dev          # localhost:3000
npm run build        # checa types + bundles
```

Env vars críticas (`.env.local`):
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
PAGARME_API_KEY=
PAGARME_MODE=live
NEXT_PUBLIC_PAGARME_PUBLIC_KEY=
PAGARME_WEBHOOK_USER=
PAGARME_WEBHOOK_PASSWORD=
RESEND_API_KEY=
RESEND_SENDER='Nautitour <onboarding@resend.dev>'
TEAM_NOTIFY_EMAIL=
CRON_SECRET=
OPENWA_URL=https://srv1973208.hstgr.cloud
OPENWA_KEY=
NEXT_PUBLIC_SITE_URL=https://nautitour-website.vercel.app
NEXT_PUBLIC_TURNSTILE_SITE_KEY=
TURNSTILE_SECRET_KEY=
UPSTASH_REDIS_REST_URL=
UPSTASH_REDIS_REST_TOKEN=
NEXT_PUBLIC_GA_ID=
NEXT_PUBLIC_GOOGLE_ADS_ID=
NEXT_PUBLIC_GOOGLE_ADS_PURCHASE_LABEL=
NEXT_PUBLIC_GOOGLE_ADS_WHATSAPP_LABEL=
NEXT_PUBLIC_SENTRY_DSN=
SENTRY_DSN=
SENTRY_AUTH_TOKEN=
SENTRY_ORG=
SENTRY_PROJECT=
```

Todas no-op se ausentes (Turnstile, Upstash, Sentry) — dev local funciona sem.

## 🚦 Workflow de PRs

1. **Branch nova partindo de main**: `git checkout -B claude/<descritivo>`
2. **Migrations via MCP** Supabase (`apply_migration`) + **SQL no `db/migrations/`** pra rastreio histórico (não é executável — só doc)
3. **Types regenerados** via MCP após migration (`generate_typescript_types`) — `src/lib/supabase/database.types.ts`
4. **`npm run build`** antes de commit. Build limpo é obrigatório.
5. **Commit** com mensagem multilinha estilo "categoria: descrição curta" + body explicando contexto
6. **Push** + **abrir PR** via MCP GitHub. NÃO mergear sem confirmação do user.

## 🧪 Test plan padrão

- Sem env vars opcionais (Turnstile/Upstash/Sentry): tudo no-op silencioso
- `npm run build` passa
- Após merge: smoke test em `nautitour-website.vercel.app`
- Pagamento real R$ 1 em `tour-de-teste` quando tocar em fluxo de payment

## 📚 Docs principais

- **`STATUS.md`** — Estado atual + roadmap + histórico de tiers
- **`admin-dashboard.md`** — Spec do painel admin (parcialmente implementado)
- **`docs/design-system/README.md`** — Design system docs
- **`design/brand-guide/README.md`** — Brand guide oficial (canônico)
- **`design/research/`** — HTMLs de pesquisa UI/UX
- **`db/migrations/README.md`** — Convenção de migrations

## 🔀 Fusão nautitour-reservas (concluída 10/jul/2026 — PRs #88–#94)

O painel externo `nautitour-reservas` (webreservas.xyz — Next 14, Prisma, NextAuth, banco Supabase separado "Reservas Escuna" sa-east-1) foi **absorvido por este projeto**. Ele nunca entrou em uso ativo, então não houve migração de dados. Plano completo em `/root/.claude/plans/quero-unir-esses-dois-spicy-pancake.md`.

### O que mudou
| Área | Como funciona agora |
|---|---|
| Ticket/QR | `/ticket/[code]` público, QR codifica o **booking_code** (email + página da reserva apontam pra ele). Só renderiza confirmed/completed; dados mínimos sem PII |
| Sync externo | **Morto** (PR #88). Colunas `nautitour_*` ainda existem — drop preparado em `029_drop_nautitour_columns.sql` (não aplicado) |
| Vendedores | Tabela `sellers` (roles `agency`/`seller`, `agency_id` self-ref, `neto_value_cents`, `pix_key`) **separada de `admins`** de propósito — `is_admin`/`isAdminUser` não ganharam callers novos. Guards `is_seller()`/`seller_id_for()` |
| Painel vendedor | `/vendedor` — client **user-scoped**: a RLS `bookings_seller_select` é a barreira de isolamento (agência vê os sellers dela). Reserva manual via RPC `seller_create_booking` (mesmo lock FOR UPDATE do checkout, status confirmed direto, `expires_at` NULL, sinal em `amount_paid_cents`) |
| Cliente sem email | Placeholder `sem-email+...@no-email.invalid` (RFC 2606) — fluxos de email pulam `.invalid` |
| Check-in | `/admin/scan` (html5-qrcode + código manual) → RPC `admin_check_in_booking` (idempotente, retorna `first_checkin`). Manifesto mantém embarcados na lista (badge) + check-in manual |
| Comissão | No 1º check-in a comissão é **registrada** em `seller_payouts` (status `pending`): `valor = min(sinal, max(0, total − neto×inteiras − floor(neto/2)×meias))`. Duplicação impossível: `booking_id UNIQUE` + claim atômico. **Pagamento é MANUAL** (decisão 10/jul): admin faz o PIX por fora e clica "Marcar como pago" em `/admin/comissoes` (mostra a chave PIX do vendedor). Registro nunca bloqueia check-in |
| EFÍ | **REMOVIDO do V1** (decisão 10/jul, junto com o split). O código do client (pix saída corrigido pra `PUT /v2/gn/pix/:idEnvio` + mTLS) está no histórico do git (PR #93, arquivo `src/lib/efi/client.ts`) — recuperar de lá na PR futura de implementações complementares. Cobrança segue 100% Pagar.me; se um dia gerar PIX de sinal pelo site, gerar pelo **Pagar.me**, não EFÍ |
| Lembrete D-1 | Vercel Cron 18:00 UTC → `/api/cron/reminders` (Bearer `CRON_SECRET`), idempotente via `bookings.reminder_sent_at` |
| Pós-passeio (avaliação Google) | Vercel Cron 13:00 UTC → `/api/cron/reviews` — pede review no Google (confirmed/completed, saída nos últimos 3 dias, idempotente via `review_request_sent_at`, migration 038). **Adormecido sem env `GOOGLE_REVIEW_URL`** |
| Recuperação de lead | Vercel Cron horário (min 30) → `/api/cron/lead-recovery` — e-mail ÚNICO "complete sua reserva" pra leads de checkout abandonado (1-48h, sem reserva não-cancelada posterior; idempotente via `lead_invitations.recovery_email_sent_at`, migration 039). Fecha a pendência da PR #68 |
| Login | Vendedor sem redirect explícito cai em `/vendedor` |

### Migrations da fusão
024 sellers+RLS · 025 seller_create_booking · 026 check-in RPC · 027 seller_payouts+claim · 028 reminder_sent_at · **029 (drop nautitour_*) PREPARADA, NÃO APLICADA**

### Pendências pós-fusão
1. **Smoke tests manuais** (nunca rodados): criar vendedor → logar → reserva manual → isolamento com 2 sellers → scan do QR → comissão registrada em `/admin/comissoes` → marcar como paga → cron com `curl -H "Authorization: Bearer $CRON_SECRET"`.
2. **Envs no Vercel**: setar `CRON_SECRET` e `BOOKING_SESSION_SECRET`; **remover** `NAUTITOUR_API_URL/KEY/SYNC_ENABLED`. (Envs `EFI_*` NÃO são mais necessárias.)
3. **Aposentadoria — EXECUTADA 18/jul** (autorizada pelo user): ✅ migration 029 aplicada (colunas `nautitour_*` dropadas); ✅ projeto Supabase "Reservas Escuna" (`zkvoergsfratdkhsgefg`) pausado. **Falta (manual, user)**: arquivar o repo GitHub `nautitour-reservas` (Settings → Archive this repository) e desativar o deploy/domínio webreservas.xyz no Vercel.
4. **Backlog — PR futura de implementações complementares**: payout automático de comissão + split PIX via EFÍ (client pronto no histórico, PR #93); cobrança de sinal PIX de reserva de vendedor **via Pagar.me** (nunca EFÍ); white-label de agência; PWA; lembrete 30min; PDF do ticket.

## 🎯 Próximos passos

1. **🎯 Épico: Blog/Conteúdo (planejado, 3 PRs — não iniciado)** — decisões consolidadas no fim da sessão 17/maio:
   - Editor: **BlockNote** (block-based estilo Notion, drag handles built-in, ~200KB gzip). Fallback Tiptap puro se React 19 + Next 16 der incompatibilidade
   - Storage: **Supabase Storage** bucket público `blog-images`, upload via server action (não expõe service role)
   - Features V1: draft/publicado, slug customizável + SEO meta (title, description, OG image), categorias, **imagem de capa obrigatória**
   - **PR 1 — Foundation**: migration 023 (`blog_posts` + `blog_categories` + RLS + bucket Supabase Storage) + types + helpers em `src/lib/blog.ts`
   - **PR 2 — Admin CRUD + Editor BlockNote**: `/admin/blog` listagem, `/admin/blog/novo`, `/admin/blog/[id]/editar`, `/admin/blog/categorias` + uploads
   - **PR 3 — Pública**: `/blog` paginada + `/blog/[slug]` com SSR/metadata dinâmica + render BlockNote readonly + sitemap.xml + link header/footer

2. **PR-Final** (swap apex `nautitour.com.br` + Resend verificado + envio efetivo do email lead-recovery) — aguarda DNS mpjunior. Infra de lead capture já implementada na PR #68 (RPC + onBlur + storage); só falta o disparo do email quando Resend domain ficar verificado.

3. **Migração Supabase pra `sa-east-1` — EXECUTADA 18/jul** (projeto novo `hpinfkvfzezuizmeqsfm` "Nautitour BR"). Falta só o cutover do lado do user no Vercel: trocar `NEXT_PUBLIC_SUPABASE_URL`/`NEXT_PUBLIC_SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` pros valores do projeto novo + redeploy (e remover envs mortas `NAUTITOUR_*`). Depois: delta re-sync de reservas feitas entre a cópia e o cutover + smoke de R$ 1. Projeto antigo pausado ~1 semana como rollback; remover o host antigo de `next.config.ts` na aposentadoria final.

### Follow-ups menores (qualidade de vida, sem urgência)
- **Setar `NEXT_PUBLIC_CLARITY_ID`** no Vercel (criar conta free em clarity.microsoft.com) — infra da PR #67 já pronta
- **Billing alerts** Vercel + Supabase pra controlar custo
- **Sentry rate limit** no SDK pra evitar storm de erros virar custo
- Refatorar os 5 callers existentes de `wa.me` (`passeio-lancha`, `locacao-escuna`, `reserva/pagamento`, `admin/inquiries`) pra usarem `buildWaUrl()` de `src/lib/whatsapp.ts` — centraliza número canônico
- Promover CSP de `Content-Security-Policy-Report-Only` pra `Content-Security-Policy` (enforce) após ~2 semanas observando violations
- Tracking de clicks no FAB de WhatsApp (Sentry breadcrumb) se quiser medir conversão
- Tier 3 admin avançado: templates de horário editáveis na UI, heatmap semanal toggle, roles extras (comandante/financeiro)

### Histórico recente (15-17/maio — 15 PRs mergeadas)
| # | Frente |
|---|---|
| #58, #59 | PR-AUDIT-1: Google Analytics 4 base (depois refatorado pra consent-gated em #66) |
| #60 | PR-AUDIT-2: ConfirmModal extraído + refatoração de cancelamentos |
| #61 | PR-AUDIT-3: trust signals inline + `/termos-de-uso` + prefers-reduced-motion |
| #62 | PR-FUP-1/db-hygiene: migration 021 — RLS otimizadas, covering indexes, search_path. Advisor 100% limpo |
| #63 | PR-FUP-2: remove fonts Plus_Jakarta+Inter + 14 CSS aliases legacy (~150KB economizados) |
| #64 | PR-FUP-3: GitHub Action `ci.yml` lint+build em PR + ESLint 9 flat config |
| #65 | PR-FUP-4: Vitest + 15 testes unitários iniciais |
| #66 | feat: cookie consent banner + GA gate + LGPD (PR 1/3 captação) |
| #67 | feat: Microsoft Clarity heatmap + CSP update (PR 3/3 captação) |
| #68 | feat: lead recapture com onBlur + migration 022 (PR 2/3 captação) |
| #69 | fix(cookies): compactar banner pra não cobrir CTAs do hero |
| #70 | 🚨 hotfix(cookies): cachear getConsent — corrige loop infinito que crashava o site (Site fora do ar!) |
| #71 | feat: photo gallery com carousel + lightbox em 4 páginas |
| #72 | 🚨 hotfix(lightbox): X e click-fora não fechavam — container cobria botões |

### Histórico — sessão 13/maio (11 PRs)
| # | Frente |
|---|---|
| #47, #48 | Rebrand customer-facing (fluxo de compra + auth) |
| #49 | PR-S: CSP + Origin check + HSTS preload (fecha pentest D6/D11/D12) |
| #50 | PR-T: refund parcial UI |
| #51 | PR-U: paginação `/admin/clientes` + componente `Pagination` |
| #52-#55 | Rebrand admin completo (financeiro/reservas/inquiries/clientes) + extrai `KpiCard` |
| #56 | Balão flutuante de WhatsApp global |
| #57 | Fix Turnstile responsivo (size: flexible) |

## 🆘 Onde achar contexto histórico

- **STATUS.md** seção "Estado atual" pra resumo executivo
- **STATUS.md** abaixo do separator pra log cronológico desde go-live
- **Git log**: `git log --oneline -50` lista PRs recentes
- **PRs no GitHub**: títulos descritivos sempre explicam o que foi feito

---

**Nota pro próximo Claude**: o user prefere PRs pequenas (1 área por PR), commits descritivos, e que eu confirme antes de tomar ações destrutivas (delete, push --force, etc). Use o GitHub MCP pra abrir PRs sempre. Quando o GitHub MCP estiver desconectado, instrua o user a abrir manualmente via URL.
