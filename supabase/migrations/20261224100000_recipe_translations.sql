-- Vraies traductions anglaises des recettes d'un foyer : { "texte français
-- normalisé": "texte anglais" }. En base et non dans le code de l'app, qui est
-- public : seuls les membres du foyer peuvent les lire. Lecture seule pour l'app.
create table public.recipe_translations (
  household_id uuid primary key references public.households(id) on delete cascade,
  phrases jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.recipe_translations enable row level security;
revoke all on public.recipe_translations from anon, authenticated;
grant select on public.recipe_translations to authenticated;
create policy recipe_translations_select_household on public.recipe_translations
  for select to authenticated
  using (household_id in (select public.get_my_household_ids()));
