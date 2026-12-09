# ☑ V4-61 — Un seul vocabulaire d'effets dans le noyau : l'ADR, les schémas, la lecture des anciennes fiches · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Ce qu'une règle fait en jeu s'écrit aujourd'hui de quatre façons : une pour les aptitudes, une pour les sorts, une pour les monstres, une pour les objets (`specs/editeur-de-fiche.md` §1.1). Un même effet, des PV temporaires par exemple, a donc deux formes et deux codes. V4-55 à V4-60 demandaient chacun de trancher cette question dans son propre ADR : six fois la même décision. Ce ticket la prend une fois, avant eux (relecture du 9 décembre). Une fois le ticket fait :
- un ADR dit quel est le vocabulaire commun et comment chaque famille s'y ramène ;
- le noyau a les types communs et le chemin d'exécution unique ;
- une ancienne fiche se relit sans rien casser.

Ce ticket ne convertit aucune famille : chaque ticket de V4-55 à V4-60 convertit la sienne.

**À faire.**
- **Lire d'abord** : `specs/editeur-de-fiche.md` §1 à §3, le catalogue de V4-54 (`docs/briques-de-regles.md`), `specs/regles-blocs.md` §2, §3 et §8, ADR 0059, 0060, 0073 et 0100, `.claude/rules/noyau.md`.
- **L'ADR**, soumis à l'auteur avant tout code. L'auteur a déjà retenu la recommandation des lignes directrices (9 décembre) : le vocabulaire commun est celui des déclencheurs et des activations, étendu. L'ADR l'écrit, le vérifie contre les comptes de V4-54, et s'arrête pour demander si les comptes le contredisent. Il tranche :
  - le vocabulaire commun : celui des déclencheurs et des activations (`zEffect`, `playable.ts`), étendu ;
  - la forme du sort : un bloc `effects` en version 2, ou un bloc `activation` (`specs/editeur-de-fiche.md` §2.3) ;
  - une seule forme de portée, de zone et de durée : les primitives `Range`, `Area`, `Duration` ;
  - ce que deviennent les champs propres à un sort (`leap`, `detect`, `damage_type_choice`) et l'effet seulement décrit ;
  - comment une zone géométrique se lit dans une scène sans plan ;
  - la relecture des anciennes fiches : fonctions `v1 → v2`, script de conversion des variantes, sauvegardes.
- **Dans le noyau, tests d'abord** :
  - les types Zod communs (cibles, liste d'effets, effet qui dure), employés par `activation` et prêts pour les autres blocs ;
  - une fonction qui applique une liste d'effets, appelée par l'exécution d'une activation ; `castSpell` s'y branchera en V4-55 ;
  - le mécanisme de relecture : une fonction pure par bloc et par version, appelée par tout ce qui lit un bloc ; aucune famille n'en a encore besoin, mais le mécanisme et son test existent ;
  - les briques manquantes les plus demandées par le catalogue de V4-54 restent des tickets à part.
- **Aucun changement de comportement** : toutes les règles jouables aujourd'hui le restent, et le relevé `docs/couverture-srd.md` ne baisse pas.
- Mettre à jour `docs/ARCHITECTURE.md` si le chemin d'exécution d'un effet change de place, et `specs/regles-blocs.md` §3 et §5.

**Sous-tâches Haiku** : régénérer `docs/couverture-srd.md` avant et après ; lister les fichiers du noyau qui appliquent un effet aujourd'hui.

**Critères d'acceptation**
- [x] L'ADR est accepté par l'auteur (9 décembre).
- [x] Les types communs existent dans `src/core`, avec leurs tests.
- [x] Un effet du vocabulaire commun n'a qu'une fonction qui l'applique ; la liste des doublons restants (sorts, monstres, objets) est écrite, avec le ticket qui retire chacun.
- [x] Le mécanisme de relecture par version existe, testé sur une fiche du SRD.
- [x] La couverture ne baisse pas ; aucune règle jouable ne cesse de l'être (les tests existants passent sans être affaiblis).
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-54, pour les comptes qui confirment le vocabulaire. Passe avant V4-55.

**Ce qui a été fait** (9 décembre 2026).
- ADR 0152 : le `zEffect` des aptitudes, étendu ; le sort garde son bloc `effects`, en v2, avec la charge d'effets commune (option 1) ; portée, zone, durée en une forme chacune ; `grant`, `repeat_save`, `described`, `detect`, `damage_type_choice`, `leap` rangés ; la zone sans plan suit la règle déjà jouée par les PNJ ; la liste des doublons et le ticket qui retire chacun.
- Noyau : `effectVocabulary.ts` (`zEffectTargets`, `zEffectList`, `zDurableEffect`, `zEffectPayload`), employé par `activation` ; `effectList.ts` (`runEffectList`), appelé par `planActivation` ; `blockVersions.ts` (`upgradeBlockData`, `upgradeBlockRows`, `currentBlockVersion`), branché sur `parseBlockData` et la résolution des fiches de `rules.ts`, testé sur Simulacre de vie (SRD).
- Aucun comportement changé : aucune donnée ni aucun bloc ne change, la couverture du SRD ne peut pas bouger (le relevé se calcule sur les blocs en base, inchangés).
