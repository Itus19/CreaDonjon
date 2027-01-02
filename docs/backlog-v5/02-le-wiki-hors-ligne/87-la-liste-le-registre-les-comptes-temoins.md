# ☐ V5-87 — Ce qui s'emporte est écrit noir sur blanc : la liste des tables, le registre, les comptes témoins · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable, `specs/wiki-hors-ligne.md`)

Thème : [02-le-wiki-hors-ligne](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Avant de copier quoi que ce soit, chaque table de la base doit avoir dit son sort (emportée, lecture seule, reste en ligne), le repère doit avoir sa forme et son fichier, et la machine doit savoir nommer les personnes de la table sans jamais leur ouvrir de session. Demande de l'auteur du 7 décembre 2026 (ADR 0141) ; conception : V5-6, ADR 0243, `specs/wiki-hors-ligne.md`.

**À faire.**
- `WIKI_CARRIED_TABLES` à côté de `GAME_SAVE_TABLES` (`src/core/saves/tables.ts`), d'après le tableau du §3.2 ; un test la confronte aux types générés, comme pour la sauvegarde.
- `src/core/wikiHorsLigne/registre.ts` : la forme du registre (Zod), `apresLeRetour`. `src/server/services/registreDuMonde.ts` : lire, écrire, oublier `mondes-emportes/<monde>.json` (modèle : `registreDesRegles.ts`), côté machine seulement.
- Les comptes témoins (§3.4) : identifiant et nom affiché, ni adresse ni mot de passe, écrits dans `auth.users` de la machine (`poste/src/noyau/comptes.ts`, ADR 0234). Vérifier qu'aucune session ne peut s'ouvrir pour eux.
- Aucune migration (spec §9) ; s'il en faut une, s'arrêter et demander avec le SQL complet.

**Sous-tâches Haiku** : lancer les vérifications, cocher le backlog.

**Critères d'acceptation**
- [ ] Le test de structure échoue quand on ajoute une table sans dire son sort.
- [ ] Un registre écrit se relit à l'identique ; un registre abîmé est dit illisible, jamais lu à moitié.
- [ ] Un compte témoin existe sur la machine sans adresse, et une demande de session à son nom est refusée (test).
- [ ] Le registre ne contient aucun texte de bloc (test).

**Dépend de.** V5-86 pour les types d'unité (peut partir en même temps).

**Ce qui a été fait** (à remplir à la clôture).
