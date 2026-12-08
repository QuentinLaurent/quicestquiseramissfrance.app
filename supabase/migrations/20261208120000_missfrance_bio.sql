-- Présentation d'une miss (quelques phrases), affichée dans sa fiche sous la profession ou l'origine.
alter table public.mf_misses add column bio text not null default '';
