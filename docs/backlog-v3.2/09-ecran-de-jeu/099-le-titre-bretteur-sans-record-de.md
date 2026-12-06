# ☑ V3.2-99 — Le titre « Bretteur » sans record de dégâts · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Vu à l'écran de fin, 28 novembre** (et sur l'accueil) : le titre de l'action préférée affiche « Attaque, ×3 ; record : {record} dégâts » quand aucun jet de dégâts n'a été enregistré.

**Cause.** `renderTemplate` (`src/core/stats/playerStats.ts`) laisse telle quelle une variable sans valeur, et `playerStats` n'envoie `record` que s'il existe (`biggestHit`). Le gabarit par défaut de la famille `favorite_action` (`src/core/stats/titleTiers.ts`) contient toujours « ; record : {record} dégâts ».

**À faire.** Une partie de gabarit entre crochets, « [; record : {record} dégâts] », disparaît entière quand l'une de ses variables manque. Les gabarits par défaut s'en servent ; l'éditeur des titres l'explique en une ligne. Pas d'interpréteur : une passe de plus dans `renderTemplate`, même règle qu'aujourd'hui (règle 7).

**Critères d'acceptation**
- [x] Tests : avec record, le texte est inchangé ; sans record, « Attaque — Rapière, ×3 ».
- [x] Ni l'accueil ni l'écran de fin n'affichent plus d'accolades (gabarits par défaut ; en base, après la migration `20261128190000_titres_record_facultatif`).
