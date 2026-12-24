/* ------------------------------------------------------------------ */
/*  COMPARER UN TITRE DE FICHIER DRIVE À CEUX DU GRIMOIRE               */
/*  Partagé avec api/drive-recipes.ts. Accents, ponctuation, majuscules  */
/*  et lettres doublées ne comptent pas, et une lettre de différence est  */
/*  tolérée sur un titre assez long (« Foccacia » = « Focaccia »).         */
/* ------------------------------------------------------------------ */
export function titleKey(title: string): string {
  return title
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/[^a-z0-9]+/g, "")
    .replace(/([a-z])\1+/g, "$1");
}

function oneEditApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1);
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
}

export function sameTitle(a: string, b: string): boolean {
  const x = titleKey(a);
  const y = titleKey(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 7 && oneEditApart(x, y));
}
