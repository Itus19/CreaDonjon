# ☑ V3.2-279 — Le dé de la pastille ne fait plus d'erreur d'hydratation · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [25-defauts-de-l-essai-local](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À l'essai V4-8 (7 décembre), React signalait une erreur d'hydratation dans `PastilleJet` : un `<div>` dans un `<p>`. Le défaut existe toujours dans `master` du 8 décembre : le résultat du jet est un `<p role="status">` qui contient `CarreDe`, et `CarreDe` rendait un `<div>`. Le même dé se trouve aussi dans le `<button>` de la pastille pendant qu'il défile.

**À faire.**
- `CarreDe` (`components/shared/DeAnime.tsx`) rend un `<span>` : la classe `flex` lui donne le même rendu, et il devient du contenu de phrase, admis dans un `<p>` comme dans un `<button>`. Ses autres usages (outil de dés, table aléatoire) ne changent pas d'aspect.
- Un test qui rend le dé dans un paragraphe et refuse tout élément de bloc.

**Sous-tâches Haiku** : rien (l'aspect ne change pas, la planche du catalogue non plus).

**Critères d'acceptation**
- [x] Le dé, figé ou en train de défiler, ne rend aucun élément de bloc (`lib/ui/carreDeRendu.test.ts`, qui échoue sur l'ancien `<div>`).
- [x] Aucun changement d'aspect : mêmes classes, seule la balise change.

**Dépend de.** Rien.

**Ce qui a été fait.** 8 décembre 2026, fil « Corriger les quatre défauts de l'essai local ». `components/shared/DeAnime.tsx` (deux `<div>` deviennent des `<span>`), test `lib/ui/carreDeRendu.test.ts`. Vérifié : le test échoue avant le correctif, passe après.
