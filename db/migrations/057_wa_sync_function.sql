-- 057: sincronização sob demanda do espelho de conversas do WhatsApp.
--
-- Contexto: a migration 056 criou `wa_messages` esperando PUSH via webhook
-- (`/api/webhooks/openwa`), mas a imagem v5 da EASY API do OpenWA aceita a
-- flag `--webhook` sem implementá-la ("v5 CLI webhook registration parity is
-- not yet restored" nos logs) e também não serve socket.io. O espelho passa
-- então a ser preenchido por PULL, sob demanda: a função `wa_sync()` chama a
-- EASY API da VPS via extensão `http`, lista os chats, busca as mensagens
-- novas e insere com dedupe (`on conflict (wa_message_id) do nothing`).
--
-- Decisão do dono (22/dez): SEM espelhamento em tempo real — só leituras
-- programadas ou solicitadas, disparadas pelo canal Claude de atendimento
-- ("whatsapp"/Duet), que roda `select wa_sync();` pelo conector Supabase e
-- lê a tabela em seguida. A rota de webhook fica no código, inerte, caso uma
-- versão futura da imagem volte a entregar eventos.
--
-- Detalhes:
--   * Chats no formato novo `@lid` são resolvidos pro id real do contato
--     (`<telefone>@c.us`, vindo de `chat.contact.id`), pra agrupar por
--     telefone e casar com `customers.phone` no purge da migration 056.
--   * Grupos (@g.us), newsletters, status@broadcast e o chat de sistema
--     0@c.us ficam de fora (mesma regra do webhook).
--   * Chat sem atividade nova desde a última mensagem espelhada (campo `t`
--     do chat vs max(wa_timestamp)) é pulado sem chamada HTTP.
--   * Mídia vira `[tipo]` e o corpo é cortado em 4000 chars, como na rota.
--   * A chave da API NÃO fica no fonte da função (pg_proc é legível por
--     authenticated): fica no Supabase Vault como secret `openwa_key`,
--     criado via `select vault.create_secret('<OPENWA_KEY>', 'openwa_key');`
--     (rodado à parte, fora deste arquivo).
--   * `security definer` com search_path pinado; execute revogado de
--     public/anon/authenticated, concedido só a service_role (e postgres).
--   * Timeout HTTP de 20s via CURLOPT_TIMEOUT (CURLOPT_TIMEOUT_MSEC não é
--     configurável em runtime na extensão http 1.6).
--
-- Aplicada via MCP em 22/dez/2026 (migrations `wa_sync_function` +
-- `wa_sync_fix_timeout_opt`). Este arquivo reflete a versão final.

create extension if not exists http with schema extensions;

create or replace function public.wa_sync()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, vault
as $$
declare
  k text;
  base constant text := 'https://srv1973208.hstgr.cloud';
  resp extensions.http_response;
  chats jsonb;
  c jsonb;
  m jsonb;
  raw_chat_id text;
  contact_id text;
  resolved_chat_id text;
  chat_t timestamptz;
  last_seen timestamptz;
  mid text;
  mtype text;
  mbody text;
  n int;
  inserted int := 0;
  chats_total int := 0;
  chats_fetched int := 0;
  erros jsonb := '[]'::jsonb;
begin
  select decrypted_secret into k
  from vault.decrypted_secrets where name = 'openwa_key' limit 1;
  if k is null then
    return jsonb_build_object('ok', false, 'error', 'secret openwa_key ausente no Vault');
  end if;

  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT', '20');

  resp := extensions.http((
    'GET', base || '/api/chats/getAll',
    array[extensions.http_header('api_key', k)], null, null
  )::extensions.http_request);
  if resp.status <> 200 then
    return jsonb_build_object('ok', false, 'error', 'chats/getAll HTTP ' || resp.status);
  end if;
  chats := (resp.content::jsonb) -> 'data';
  if chats is null or jsonb_typeof(chats) <> 'array' then
    return jsonb_build_object('ok', false, 'error', 'resposta inesperada de chats/getAll');
  end if;

  for c in select * from jsonb_array_elements(chats) loop
    raw_chat_id := coalesce(c #>> '{id,_serialized}', c ->> 'id');
    if raw_chat_id is null
       or raw_chat_id like '%@g.us'
       or raw_chat_id like '%@newsletter'
       or raw_chat_id = 'status@broadcast'
       or raw_chat_id = '0@c.us'
       or coalesce((c ->> 'isGroup')::boolean, false) then
      continue;
    end if;
    chats_total := chats_total + 1;

    -- chats @lid viram o id real do contato (telefone@c.us) quando possível
    contact_id := coalesce(c #>> '{contact,id,_serialized}', c #>> '{contact,id}');
    resolved_chat_id := case
      when contact_id like '%@c.us' then contact_id
      else raw_chat_id
    end;

    -- pula o chat se nada novo desde a última mensagem espelhada
    chat_t := case when c ->> 't' ~ '^[0-9]+$'
                   then to_timestamp((c ->> 't')::bigint) end;
    select max(wa_timestamp) into last_seen
    from public.wa_messages where chat_id = resolved_chat_id;
    if chat_t is not null and last_seen is not null and chat_t <= last_seen then
      continue;
    end if;

    begin
      resp := extensions.http((
        'GET', base || '/api/messages/getAll?chatId=' || extensions.urlencode(raw_chat_id),
        array[extensions.http_header('api_key', k)], null, null
      )::extensions.http_request);
      if resp.status <> 200 or jsonb_typeof((resp.content::jsonb) -> 'data') <> 'array' then
        erros := erros || to_jsonb(raw_chat_id);
        continue;
      end if;
      chats_fetched := chats_fetched + 1;

      for m in select * from jsonb_array_elements((resp.content::jsonb) -> 'data') loop
        if jsonb_typeof(m) <> 'object' then continue; end if;
        mid := coalesce(m #>> '{id,_serialized}', m ->> 'id');
        if mid is null or m ->> 't' is null then continue; end if;
        mtype := coalesce(m ->> 'type', 'chat');
        mbody := case when mtype = 'chat'
                      then left(coalesce(m ->> 'body', ''), 4000)
                      else '[' || mtype || ']' end;
        insert into public.wa_messages
          (wa_message_id, chat_id, from_me, body, message_type, wa_timestamp)
        values
          (mid, resolved_chat_id,
           coalesce((m ->> 'fromMe')::boolean, false),
           mbody, mtype, to_timestamp((m ->> 't')::numeric))
        on conflict (wa_message_id) do nothing;
        get diagnostics n = row_count;
        inserted := inserted + n;
      end loop;
    exception when others then
      erros := erros || to_jsonb(raw_chat_id || ': ' || sqlerrm);
    end;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'chats', chats_total,
    'chats_sincronizados', chats_fetched,
    'novas_mensagens', inserted,
    'erros', erros
  );
end;
$$;

comment on function public.wa_sync() is
  'Puxa os chats/mensagens da EASY API do OpenWA (VPS) e espelha em wa_messages. Rodar sob demanda: select wa_sync();';

revoke execute on function public.wa_sync() from public, anon, authenticated;
grant execute on function public.wa_sync() to service_role;
