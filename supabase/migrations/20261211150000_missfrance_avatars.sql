-- Photo de profil des joueurs : une petite image JPEG (redimensionnée par le navigateur),
-- enregistrée en base et lisible uniquement par les joueurs connectés.
create table public.mf_avatars (
    player_id uuid primary key references public.mf_players (id) on delete cascade,
    -- null = photo retirée (la ligne reste pour que les autres navigateurs l'apprennent).
    image text check (image is null or (char_length(image) <= 80000 and image like 'data:image/jpeg;base64,/9j/%')),
    updated_at timestamptz not null default now()
);
alter table public.mf_avatars enable row level security;
revoke all on public.mf_avatars from anon, authenticated;

create function public.mf_set_avatar(p_token text, p_image text) returns void
language plpgsql security definer set search_path = '' as $$
declare
    v_player uuid := public.mf_session_player(p_token);
begin
    if v_player is null then
        raise exception 'Session expirée, reconnectez-vous' using errcode = '28000';
    end if;
    if p_image is not null and (char_length(p_image) > 80000 or p_image not like 'data:image/jpeg;base64,/9j/%') then
        raise exception 'Cette image ne peut pas servir de photo de profil';
    end if;
    insert into public.mf_avatars (player_id, image) values (v_player, p_image)
    on conflict (player_id) do update set image = excluded.image, updated_at = now();
end;
$$;

-- Photos modifiées depuis p_since (toutes si p_since est null).
create function public.mf_avatars(p_token text, p_since timestamptz)
returns table (player_id uuid, image text, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
    select a.player_id, a.image, a.updated_at
    from (select public.mf_session_player(p_token) as pid) s
    join public.mf_avatars a on s.pid is not null
    where p_since is null or a.updated_at > p_since;
$$;

revoke execute on function public.mf_set_avatar(text, text), public.mf_avatars(text, timestamptz) from public, anon, authenticated;
grant execute on function public.mf_set_avatar(text, text), public.mf_avatars(text, timestamptz) to anon, authenticated;
