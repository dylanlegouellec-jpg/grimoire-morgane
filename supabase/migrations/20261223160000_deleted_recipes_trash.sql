-- Corbeille des recettes : une recette supprimée par erreur était perdue pour
-- de bon. Un déclencheur copie désormais chaque recette supprimée dans
-- deleted_recipes, quelle que soit la version de l'app (ou l'appareil) qui
-- supprime. Rien n'est effacé automatiquement.

create table public.deleted_recipes (
  id text not null,
  household_id uuid not null references public.households(id) on delete cascade,
  recipe jsonb not null,
  deleted_at timestamptz not null default now(),
  -- Le foyer fait partie de la clé : personne ne peut écraser la corbeille
  -- d'un autre foyer en réutilisant un identifiant.
  primary key (household_id, id)
);

alter table public.deleted_recipes enable row level security;
revoke all on public.deleted_recipes from anon, authenticated;
-- Ni ajout ni modification directs : seul le déclencheur écrit ici.
grant select, delete on public.deleted_recipes to authenticated;
create policy "deleted_recipes_select_household" on public.deleted_recipes for select to authenticated
  using (household_id in (select public.get_my_household_ids()));
create policy "deleted_recipes_delete_household" on public.deleted_recipes for delete to authenticated
  using (household_id in (select public.get_my_household_ids()));

create function public.recipe_to_trash() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if old.household_id is not null then
    insert into deleted_recipes (id, household_id, recipe) values (old.id, old.household_id, to_jsonb(old))
    on conflict (household_id, id) do update set recipe = excluded.recipe, deleted_at = now();
  end if;
  return old;
end;
$$;
create trigger recipe_to_trash before delete on public.recipes
  for each row execute function public.recipe_to_trash();

-- Une recette revenue dans le grimoire quitte la corbeille.
create function public.recipe_out_of_trash() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  delete from deleted_recipes where household_id = new.household_id and id = new.id;
  return new;
end;
$$;
create trigger recipe_out_of_trash after insert on public.recipes
  for each row execute function public.recipe_out_of_trash();

revoke execute on function public.recipe_to_trash() from public, anon, authenticated;
revoke execute on function public.recipe_out_of_trash() from public, anon, authenticated;

-- Droits de l'appelant (security invoker) : les règles d'accès des deux tables
-- s'appliquent. Rejouable sans risque (file hors ligne).
create function public.restore_recipe(p_id text) returns void
language plpgsql security invoker set search_path to 'public' as $$
begin
  if exists (select 1 from recipes where id = p_id) then return; end if;
  insert into recipes
    select (jsonb_populate_record(null::recipes, d.recipe)).* from deleted_recipes d where d.id = p_id limit 1;
  if not found then raise exception 'Recette absente de la corbeille.'; end if;
end;
$$;
revoke execute on function public.restore_recipe(text) from public, anon;
grant execute on function public.restore_recipe(text) to authenticated;
