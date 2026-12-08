-- Photos supplémentaires d'une miss (noms de fichier du bucket miss-photos ou URL complètes),
-- affichées après la photo principale `photo`.
alter table public.mf_misses add column photos text[] not null default '{}';
