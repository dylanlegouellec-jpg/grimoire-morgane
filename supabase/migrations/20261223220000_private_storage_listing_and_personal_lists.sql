-- Audit du 23/12/2026.
--
-- 1. Photos : un visiteur NON connecté pouvait lister les dossiers des
--    espaces « recipe-images » et « avatars » (donc les identifiants des
--    foyers et des comptes). L'affichage des photos passe par leur adresse
--    publique, qui n'utilise pas ces règles : rien ne change dans l'app.
alter policy "recipe_images_public_select" on storage.objects using (
  bucket_id = 'recipe-images'
  and (storage.foldername(name))[1] in (select public.get_my_household_ids()::text)
);
alter policy "avatars_public_select" on storage.objects using (
  bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text
);

-- 2. Listes de courses « personnelles » : masquées dans l'app aux autres
--    membres du foyer, mais lisibles par eux dans la base. Une vieille liste
--    personnelle sans propriétaire reste accessible à tout le foyer.
alter policy "shopping_lists_select_household" on public.shopping_lists using (
  household_id in (select public.get_my_household_ids())
  and (scope is distinct from 'personal' or user_id is null or user_id = (select auth.uid()))
);
alter policy "shopping_lists_insert_household" on public.shopping_lists with check (
  household_id in (select public.get_my_household_ids())
  and (scope is distinct from 'personal' or user_id is null or user_id = (select auth.uid()))
);
alter policy "shopping_lists_update_household" on public.shopping_lists using (
  household_id in (select public.get_my_household_ids())
  and (scope is distinct from 'personal' or user_id is null or user_id = (select auth.uid()))
) with check (
  household_id in (select public.get_my_household_ids())
  and (scope is distinct from 'personal' or user_id is null or user_id = (select auth.uid()))
);
alter policy "shopping_lists_delete_household" on public.shopping_lists using (
  household_id in (select public.get_my_household_ids())
  and (scope is distinct from 'personal' or user_id is null or user_id = (select auth.uid()))
);
