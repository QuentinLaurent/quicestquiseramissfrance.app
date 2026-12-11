-- Réactions par émoji sur les messages du tchat.
create table public.mf_message_reactions (
    message_id bigint not null references public.mf_messages (id) on delete cascade,
    player_id uuid not null references public.mf_players (id) on delete cascade,
    emoji text not null check (emoji in ('👍', '😂', '😮', '😭', '🔥', '❤️')),
    created_at timestamptz not null default now(),
    primary key (message_id, player_id, emoji)
);
create index mf_message_reactions_player_idx on public.mf_message_reactions (player_id);
alter table public.mf_message_reactions enable row level security;
revoke all on public.mf_message_reactions from anon, authenticated;

-- Ajoute la réaction du joueur, ou la retire s'il l'avait déjà mise.
create function public.mf_chat_react(p_token text, p_message bigint, p_emoji text) returns void
language plpgsql security definer set search_path = '' as $$
declare
    v_player uuid := public.mf_session_player(p_token);
begin
    if v_player is null then
        raise exception 'Session expirée, reconnectez-vous' using errcode = '28000';
    end if;
    if p_emoji is null or p_emoji not in ('👍', '😂', '😮', '😭', '🔥', '❤️') then
        raise exception 'Réaction non autorisée';
    end if;
    if not exists (select 1 from public.mf_messages m join public.mf_game g on g.edition = m.edition where m.id = p_message) then
        raise exception 'Message introuvable';
    end if;
    delete from public.mf_message_reactions
     where message_id = p_message and player_id = v_player and emoji = p_emoji;
    if not found then
        insert into public.mf_message_reactions (message_id, player_id, emoji) values (p_message, v_player, p_emoji);
    end if;
    -- Signal « il y a du nouveau » suivi en direct par les navigateurs.
    update public.mf_chat_state set updated_at = now() where id;
end;
$$;

-- Réactions de l'édition en cours, regroupées par message et par émoji.
create function public.mf_chat_reactions(p_token text)
returns table (message_id bigint, emoji text, total int, mine boolean)
language sql stable security definer set search_path = '' as $$
    select r.message_id, r.emoji, count(*)::int, bool_or(r.player_id = s.pid)
    from (select public.mf_session_player(p_token) as pid) s
    join public.mf_message_reactions r on s.pid is not null
    join public.mf_messages m on m.id = r.message_id
    join public.mf_game g on g.edition = m.edition
    group by r.message_id, r.emoji;
$$;

revoke execute on function public.mf_chat_react(text, bigint, text), public.mf_chat_reactions(text) from public, anon, authenticated;
grant execute on function public.mf_chat_react(text, bigint, text), public.mf_chat_reactions(text) to anon, authenticated;
