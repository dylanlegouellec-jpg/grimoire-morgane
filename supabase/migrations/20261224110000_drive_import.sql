-- Import depuis un dossier Google Drive partagé avec l'app (api/drive-recipes.ts).

-- Le dossier relié à chaque foyer. Lecture par le foyer seulement ; AUCUNE
-- écriture depuis l'app : sinon n'importe quel compte pourrait relier son foyer
-- au dossier d'un autre et le lire.
create table public.drive_folders (
  household_id uuid primary key references public.households(id) on delete cascade,
  folder_id text not null,
  created_at timestamptz not null default now()
);
alter table public.drive_folders enable row level security;
revoke all on public.drive_folders from anon, authenticated;
grant select on public.drive_folders to authenticated;
create policy "drive_folders_select_household" on public.drive_folders for select to authenticated
  using (household_id in (select public.get_my_household_ids()));

-- Fichiers déjà importés ou ignorés : plus proposés, pour tout le foyer.
create table public.drive_seen_files (
  household_id uuid not null references public.households(id) on delete cascade,
  file_id text not null,
  created_at timestamptz not null default now(),
  primary key (household_id, file_id)
);
alter table public.drive_seen_files enable row level security;
revoke all on public.drive_seen_files from anon, authenticated;
grant select, insert on public.drive_seen_files to authenticated;
create policy "drive_seen_files_select_household" on public.drive_seen_files for select to authenticated
  using (household_id in (select public.get_my_household_ids()));
create policy "drive_seen_files_insert_household" on public.drive_seen_files for insert to authenticated
  with check (household_id in (select public.get_my_household_ids()));
