# ☐ V4-136 — Les actions bonus et réactions des monstres jouées par le moteur · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Ce que V4-135 (10 décembre, ADR 0160) a laissé. Les fiches de monstres du SRD 2024 ont maintenant leurs 75 actions bonus et 22 réactions, mais le moteur n'en joue que 13 (les sauvegardes lues dans le texte et la Parade). Les autres sont affichées avec la puce « décrite ».

**À faire.**
- **Lire d'abord** : `docs/adr/0160-la-fiche-de-creature.md`, `src/core/rules/actionDeCreature.ts` (`jeuDuTexte`), `src/core/rules/npcSpells.ts`.
- **Lancer un sort en action bonus ou en réaction** (Foulée brumeuse, Aide divine 2/jour, Magie protectrice : Contresort ou Bouclier) : la brique `play.spellcasting` existe ; le tour du PNJ doit la jouer avec son coût et son usage partagé.
- **Les actions communes en action bonus** (Ruse : Foncer, Se désengager, Se cacher ; Fuite agile) : le tour du PNJ les joue avec le code de V4-66.
- **Le reste** : se téléporter (C12, V4-113), bondir et charger (déplacement), changer de forme (texte, sans effet en combat), avaler (V4-115 ou un ticket à part), les réactions à un déclencheur (Fractionnement, Regard troublant : brique A8 de V4-109).
- **Données** : les 19 créatures du SRD 2024 absentes de `srd-2024.json` (Pirate, Capitaine de la garde, Fantassin, Allosaure…) entrent dans la donnée, avec leur traduction.

**Critères d'acceptation**
- [ ] En solo et à la table, un PNJ avec Foulée brumeuse ou Ruse s'en sert en action bonus.
- [ ] `docs/couverture-srd.md` est régénéré ; la part des monstres jouables monte.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-135, V4-66. Le téléport : V4-113.
