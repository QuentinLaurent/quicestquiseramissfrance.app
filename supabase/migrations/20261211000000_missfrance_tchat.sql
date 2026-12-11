-- Tchat entre joueurs. Les messages ne sont lisibles que par les joueurs connectés,
-- via des fonctions qui vérifient leur session.

create table public.mf_messages (
    id bigint generated always as identity primary key,
    edition text not null,
    player_id uuid not null references public.mf_players (id) on delete cascade,
    body text not null default '',
    -- GIF Giphy uniquement : aucune autre adresse n'est acceptée.
    gif_url text,
    created_at timestamptz not null default now(),
    constraint mf_messages_content check (char_length(body) <= 500 and (btrim(body) <> '' or gif_url is not null)),
    constraint mf_messages_gif check (gif_url is null
        or (gif_url ~ '^https://media[0-9]*\.giphy\.com/' and char_length(gif_url) <= 600))
);
create index mf_messages_edition_idx on public.mf_messages (edition, id);
create index mf_messages_player_idx on public.mf_messages (player_id, created_at);
alter table public.mf_messages enable row level security;
revoke all on public.mf_messages from anon, authenticated;

-- Une seule ligne, publique : elle ne dit que « il y a du nouveau ». Les navigateurs la
-- suivent en direct, puis demandent les messages avec leur session.
create table public.mf_chat_state (
    id boolean primary key default true check (id),
    last_id bigint not null default 0,
    updated_at timestamptz not null default now()
);
insert into public.mf_chat_state default values;
alter table public.mf_chat_state enable row level security;
revoke all on public.mf_chat_state from anon, authenticated;
grant select on public.mf_chat_state to anon, authenticated;
create policy "mf_chat_state lecture publique" on public.mf_chat_state for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.mf_chat_state;

create function public.mf_chat_send(p_token text, p_body text, p_gif text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
    v_player uuid := public.mf_session_player(p_token);
    v_body text := btrim(coalesce(p_body, ''));
    v_gif text := nullif(btrim(coalesce(p_gif, '')), '');
    v_id bigint;
begin
    if v_player is null then
        raise exception 'Session expirée, reconnectez-vous' using errcode = '28000';
    end if;
    if v_body = '' and v_gif is null then
        raise exception 'Message vide';
    end if;
    if char_length(v_body) > 500 then
        raise exception 'Message trop long (500 caractères maximum)';
    end if;
    if v_gif is not null and (v_gif !~ '^https://media[0-9]*\.giphy\.com/' or char_length(v_gif) > 600) then
        raise exception 'Ce GIF n''est pas autorisé';
    end if;
    if (select count(*) from public.mf_messages
        where player_id = v_player and created_at > now() - interval '1 minute') >= 20 then
        raise exception 'Doucement : trop de messages à la suite';
    end if;
    insert into public.mf_messages (edition, player_id, body, gif_url)
    select g.edition, v_player, v_body, v_gif from public.mf_game g
    returning id into v_id;
    -- Le projet refuse les UPDATE sans WHERE pour les appels venant de l'API.
    update public.mf_chat_state set last_id = v_id, updated_at = now() where id;
    return v_id;
end;
$$;

-- Messages de l'édition en cours après p_after (les 200 derniers au plus).
create function public.mf_chat_list(p_token text, p_after bigint)
returns table (id bigint, player_id uuid, name text, body text, gif_url text, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
begin
    if public.mf_session_player(p_token) is null then
        raise exception 'Session expirée, reconnectez-vous' using errcode = '28000';
    end if;
    return query
        select t.id, t.player_id, t.name, t.body, t.gif_url, t.created_at
        from (
            select m.id, m.player_id, p.name, m.body, m.gif_url, m.created_at
            from public.mf_messages m
            join public.mf_players p on p.id = m.player_id
            join public.mf_game g on g.edition = m.edition
            where m.id > coalesce(p_after, 0)
            order by m.id desc
            limit 200
        ) t
        order by t.id;
end;
$$;

revoke execute on function public.mf_chat_send(text, text, text), public.mf_chat_list(text, bigint) from public, anon, authenticated;
grant execute on function public.mf_chat_send(text, text, text), public.mf_chat_list(text, bigint) to anon, authenticated;

-- Modération : un admin peut lire et supprimer les messages.
grant select, delete on public.mf_messages to authenticated;
create policy "mf_messages admin lit" on public.mf_messages for select to authenticated using ((select public.mf_is_admin()));
create policy "mf_messages admin supprime" on public.mf_messages for delete to authenticated using ((select public.mf_is_admin()));
