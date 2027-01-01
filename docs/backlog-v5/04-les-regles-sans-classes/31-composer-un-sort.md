# ☑ V5-31 — Composer un sort : intention, élément, réglages · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Le cœur de la magie (§7.2 à §7.4). Une fois le ticket fait, le noyau transforme une composition en charge d'effets, avec son coût et son plafond.

**À faire.**
- Tests d'abord. Composition vers charge d'effets du vocabulaire commun (ADR 0152), jouée par `runEffectList` : aucun exécuteur nouveau.
- Le coût (table des réglages), le plafond, forcer et le contrecoup (une table tirée, brique G4), les mélanges cachés tant qu'on n'a pas essayé.
- Une composition qui demande une brique absente est refusée avec la raison en mots (§7.6) ; jamais d'effet seulement décrit.
- Lignes directrices à écrire par Fable avant le code : la table intention × brique, et les douze premiers sorts de référence avec leur charge attendue.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] « Blesser + Feu, 8d6, rayon 6 m » coûte 5 et donne la même charge que Boule de feu (test).
- [x] Feu 4 et Blesser 9 plafonnent le sort à 4 points (test).
- [x] Forcer de 6 points est refusé ; forcer de 3 demande un jet de Volonté contre 10 + coût (test).

**Dépend de.** V5-30.

**Ce qui a été fait** (31 décembre 2026, sans migration)
- `src/core/rules/composer.ts` : une composition donne une fiche de sort ordinaire et son coût poste par poste, ou un refus avec sa raison (dite par `src/i18n/magieFr.ts`). Le plafond, l'effort et le contrecoup y sont aussi.
- `src/core/rules/pouvoirsMagiques.ts` : la table fermée intention × pouvoir × briques, reprise au §7.2 de la spécification avec treize sorts de référence. Elle tient lieu des lignes directrices.
- Éléments, intentions, mélanges et contrecoup sont des données de la fiche de compétence (`skill.magic`).

- **L'armure magique** (choix de l'auteur, 1er janvier 2027) : pouvoir `armor` de Protéger, sur soi, 3 points pour une heure. Base 13 sans armure, et Protéger compte parmi les défenses. Corrigé au passage : Armure du mage ajoutait tout le niveau de Réflexes à la base, puis encore sa moitié.

**Limites**
- Les éléments qui ouvrent l'armure magique sont dans le fichier de règles de l'auteur : il faut le réimporter pour la voir dans l'atelier.
- Un sort a un seul pouvoir ; seul un coup porte en plus un état et une poussée.
- Sept pouvoirs attendent leur brique, faite par V5-40 et V5-41 : le temps, l’esprit, la matière et le ciel. Agir sur un lieu qu'on ne voit pas (+4) n'a pas de brique non plus.
- Les murs, les zones qui restent et les créatures appelées existent en briques mais n'ont pas encore de pouvoir : à ajouter à la table quand l'usage le demandera.
- Lancer le sort en jeu : V5-32.
