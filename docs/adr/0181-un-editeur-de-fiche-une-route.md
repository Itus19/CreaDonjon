# ADR 0181 — Un éditeur de fiche, une route d'enregistrement, une surcharge par bloc

**Statut :** acceptée (V4-63, 20 décembre 2026 ; esquisses A, B, B choisies par l'auteur)

**Contexte.** Cinq formulaires « Créer un/une… » avaient chacun sa route et son constructeur (`homebrew*.ts`), et ne savaient modifier qu'une fiche maison. Modifier une fiche du SRD dans sa variante passait par « Créer une version maison » (copie entière, ADR 0072) ou par l'éditeur de briques (trois types de bloc seulement).

**Options.** (1) Garder un formulaire par famille et le brancher sur les nouvelles fiches. (2) Une coquille qui ne connaît aucune famille, un registre d'éditeurs de bloc, une route qui reçoit des blocs déjà dans leur forme finale et les valide par le schéma de chaque type.

**Décision.** Option 2 (`specs/editeur-de-fiche.md` §4). `PUT /api/worlds/[slug]/rules/sheet` reçoit `{ entryKey?, entryType, name, blocks }` ; `construireFiche` (noyau, pur) valide ; le serveur écrit dans la variante active seulement. Une fiche maison se réécrit d'un tenant (`replaceHomebrewEntry`) ; une fiche héritée reçoit une surcharge par bloc changé, calculée par `planDeSurcharge` (`add_block` / `replace_block` / `remove_block` ; un bloc identique à celui d'en dessous ne s'écrit pas, et une surcharge propre qui y revient se réécrit). Le nom d'une fiche héritée ne change pas. L'éditeur lit la donnée de base, non traduite (`GET` de la même route) : la page, elle, montre la fiche traduite et dépliée.

**Conséquences.** Brancher une famille = écrire les éditeurs de ses blocs (`components/rules/editeur/registre.tsx`, `BLOCS_SAISIS`) et supprimer son ancien formulaire et sa route. Pour une famille branchée, « Modifier » vaut pour toute fiche de la variante, et les entrées « Créer une version maison » et « briques » du ⋮ disparaissent. Les effets d'un sort se saisissent avec les briques des aptitudes (le bloc n'est réécrit que si l'on y touche) ; leurs citations vivent dans `effects.passages`.
