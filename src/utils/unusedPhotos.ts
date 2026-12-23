import { getSupabaseClient } from "./supabaseClient";
import { RECIPE_IMAGE_BUCKET, thumbPathFor } from "./thumbnails";

export interface UnusedPhoto {
  path: string;
  createdAt: string;
  url: string; // photo pleine taille
}

// Photos du foyer qui ne servent plus à aucune recette, ni à une recette de
// la corbeille (calculé par la base, voir la migration unused_recipe_photos).
export async function fetchUnusedPhotos(): Promise<UnusedPhoto[]> {
  const client = getSupabaseClient();
  if (!client) return [];
  const { data, error } = await client.rpc("unused_recipe_photos");
  if (error) throw error;
  return ((data || []) as { path: string; created_at: string }[]).map((row) => ({
    path: row.path,
    createdAt: row.created_at,
    url: client.storage.from(RECIPE_IMAGE_BUCKET).getPublicUrl(row.path).data.publicUrl,
  }));
}

// Efface pour de bon les photos demandées ET leurs miniatures. Redemande la
// liste juste avant : une photo remise sur une recette entre-temps (par un
// autre membre du foyer) n'est jamais effacée.
export async function erasePhotos(paths: string[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  const unused = new Set((await fetchUnusedPhotos()).map((p) => p.path));
  const targets = paths.filter((p) => unused.has(p));
  if (!targets.length) return;
  const files = targets.flatMap((p) => [p, thumbPathFor(p)]).filter((p): p is string => !!p);
  const { error } = await client.storage.from(RECIPE_IMAGE_BUCKET).remove(files);
  if (error) throw error;
}
