# ☐ V5-57 — Le fournisseur d'images : une consigne entre, un fichier sort, un appel à la fois · `M` · **avec modèle IA** · Modèle conseillé : Opus (lignes directrices : Fable, V5-55)

Thème : [05-les-images-du-monde](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Étude.** `docs/audit/2026-12-30-generateur-d-images.md`. §3, §6.

**Spec.** `specs/images-du-monde.md` §2 (invariants), §5 (reteinte, repeint), §6 (contrat du fournisseur), §7 (fichiers, `assets.generated`), §8 (fiche de modèle), §12 (tests). ADR 0242, **proposé** : ne pas coder avant l'accord de l'auteur sur la dépendance et la colonne.

**Objectif.** L'app ne sait parler qu'à des modèles de texte. Une fois le ticket fait, elle sait demander une image à un moteur local, sans jamais gêner le récit.

**À faire.**
- Dans `src/server/ai/` (règle 12) : une interface de fournisseur d'images et un adaptateur pour le moteur choisi par V5-55.
- Passer par la file locale de V4-26 : jamais une image pendant qu'un récit s'écrit.
- Écrire `ai_usage_log` à chaque appel, réussi ou non (règle 13).
- Ranger le fichier par l'interface de stockage (règle 24), converti et réduit avant tout envoi en ligne (`uploadAsset`, `docs/QUOTAS.md` Q5).
- Enregistrer en WebP (demande de l'auteur, étude §9), et agrandir les images de lieu quatre fois (étude §8).
- Accepter une image de départ et une force (image vers image) : le léger repeint après reteinte (étude §11) et le portrait d'un proche (V5-84) en dépendent.
- Appliquer la reteinte rendue par la consigne (V5-56) : une opération sur les pixels, sans modèle.
- Sans moteur d'images joignable : une erreur dite, jamais un blocage.
- Valider l'entrée par Zod (règle 4).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une consigne rend un fichier d'image avec un moteur local joignable.
- [ ] Une demande d'image attend la fin d'un récit en cours (test de la file).
- [ ] Une ligne `ai_usage_log` par appel, y compris en échec.
- [ ] Aucun appel hors de `src/server/ai/`.

**Dépend de.** V5-55.

**Ce qui a été fait** (à remplir à la clôture).
