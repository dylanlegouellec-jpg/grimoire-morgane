-- Corbeille des photos : les photos du foyer qui ne servent plus à aucune
-- recette (photo remplacée, illustration refaite...). Rien n'est déplacé ni
-- effacé ici : l'app les montre dans la corbeille, où l'on peut les remettre
-- sur une recette ou les effacer soi-même.
--
-- SECURITY DEFINER : vérifie aussi les recettes des AUTRES foyers (une recette
-- partagée peut garder l'adresse de la photo), sans rien en révéler. Seules les
-- photos des foyers de l'appelant sont renvoyées. Le délai d'un jour laisse
-- le temps d'enregistrer une recette dont la photo vient d'être envoyée.
create function public.unused_recipe_photos()
returns table (path text, created_at timestamptz)
language sql stable security definer set search_path to '' as $$
  select o.name, o.created_at
  from storage.objects o
  where o.bucket_id = 'recipe-images'
    and (storage.foldername(o.name))[1] in (select public.get_my_household_ids()::text)
    and o.name !~ '\.thumb\.[a-z]+$'
    and o.created_at < now() - interval '1 day'
    and not exists (select 1 from public.recipes r where position(o.name in r.image_url) > 0)
    and not exists (select 1 from public.deleted_recipes d where position(o.name in d.recipe->>'image_url') > 0)
  order by o.created_at desc;
$$;
revoke execute on function public.unused_recipe_photos() from public, anon;
grant execute on function public.unused_recipe_photos() to authenticated;
