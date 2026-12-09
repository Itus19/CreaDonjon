# ☑ V4-123 — Les convocations en solo : une créature alliée que le moteur fait jouer · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de [V4-117](117-les-convocations-en-formules.md), demandée par l'auteur le 9 décembre. À la table, une convocation pose une ligne de combat alliée, avec un profil calculé au lancer. En solo, `summon` ne fait rien : le tour le dit, et rien ne change. Une fois le ticket fait, un sort de convocation lancé en solo fait apparaître la créature dans la scène, alliée du personnage. Elle joue juste après lui, suit les ordres donnés dans sa phrase (« le dragon souffle sur les gardes »), prend l'action Esquiver sans ordre, et disparaît à 0 PV ou à la fin du sort.

**À faire.**
- **Lire d'abord** : `docs/adr/0104-le-cap-du-mode-solo.md`, ADR 0121 (combat solo), `soloNpcTurns.ts`, `castSoloSpell`, `combatForms.ts`.
- **La créature dans l'état du combat solo** : son profil (`creatureProfile`), ses PV et sa source (sort et concentration). La fin de la concentration la renvoie.
- **Son tour** : juste après le personnage. L'ordre est lu dans la phrase par le lexique (cible, attaque, action), sinon elle prend Esquiver. Ses attaques passent par l'effet `attack` et la multiattaque (V4-104), avec le nombre d'attaques du profil.
- **Les PNJ la prennent pour cible** selon leur but de combat, comme un autre adversaire.
- **Affichage** : si la créature demande un élément d'écran nouveau, **esquisses d'abord**.
- Tests du noyau d'abord.

**Critères d'acceptation**
- [x] Convocation de dragon lancée en solo pose l'esprit draconique, qui attaque la cible nommée dans la phrase suivante.
- [x] Sans ordre, il esquive ; à 0 PV ou à la fin de la concentration, il disparaît.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-117 ; V4-64 (tour en plusieurs gestes).

**Ce qui a été fait** (9 décembre 2026).
- **Noyau** (`src/core/rules/convocation.ts`, tests d'abord) : `convocationsDeLActivation` (les `summon` de la première activation, nombre évalué au lancer) ; `attaquesDuConvoque` (une action de la fiche qui inflige des dégâts sans jet de sauvegarde est une attaque ; bonus de l'action ou du profil, dés chiffrés avec le niveau du sort ; sans bonus connu, aucune attaque inventée ; `parTour` = la multiattaque du profil) ; `ordreAuConvoque` (lexique fermé : le convoqué sujet de la phrase, « Le dragon attaque le garde », ou destinataire, « J'ordonne à l'esprit de… » ; la cible est le premier adversaire nommé après ; sans cible, il se protège ; « Je soigne le dragon » n'est pas un ordre) ; `nomsDuConvoque` (son nom, ses mots, et ceux du sort : « dragon »).
- **Scène** : `scene.convoques` (facultatif, sans migration) : la ligne de combat, le maître, les noms, les attaques chiffrées au lancer (règle 16 : rien sur la fiche), `parTour` et l'ordre reçu.
- **Lancer** (`soloConvocations.ts`, appelé par `castSoloSpell` quand le sort n'a pas d'autre effet joué) : la créature entre au combat à côté du personnage (`insertSummonedParticipant`, CA et PV du profil), avec son initiative (elle joue juste après lui). Un sort à concentration la tient par un effet sur le lanceur : la rupture l'expire, et `endFormsAndSummons` renvoie la créature. Hors combat, rien n'est posé ; le fait le dit.
- **Ordre** : la route du tour reconnaît l'ordre sans modèle (`ordreAuxConvoquesEnCombat`) ; la boucle le joue sans rien dépenser (`donnerOrdreSolo`) : le tour du personnage continue. L'ordre tient jusqu'au suivant, ou jusqu'à ce que la cible ne se batte plus.
- **Son tour** (`jouerTourDesPnj`) : l'ordre d'attaquer, ses attaques répétées `parTour` fois par `frapper` (l'effet `attack`, états, abri sur le plan) ; sans ordre, ou la cible hors de combat, l'action Esquiver. À 0 PV, sa ligne est supprimée et la scène l'oublie ; le combat fini aussi. Les PNJ la visent comme tout adversaire (sa ligne est dans l'autre camp).
- Tests : `convocation.test.ts` (noyau), `soloNpcTurnsConvocation.test.ts` (base simulée : trois Saignées à +8 juste après le maître, Esquiver sans ordre, disparition à 0 PV).
- **Limites** : le Souffle (une action à sauvegarde) n'est pas joué ; la créature ne se déplace pas sur le plan (elle atteint sa cible, comme l'esprit volant du SRD) ; une variante de convocation attend V4-121 ; hors combat, la créature reste au récit. Aucun écran nouveau : la ligne apparaît dans le combat comme les autres.
