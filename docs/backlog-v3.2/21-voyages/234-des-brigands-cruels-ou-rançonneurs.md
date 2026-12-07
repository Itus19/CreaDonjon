# ☑ V3.2-234 — Des brigands cruels ou rançonneurs : attaquer ou exiger la bourse · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Sorti de V3.2-227. Choix de l'auteur (7 décembre) : « cela dépend de leur cruauté et de leur détermination, cela peut être soit l'un soit l'autre ». Des brigands qui barrent la route attaquent d'emblée ou exigent la bourse selon leur humeur ; le joueur paie, refuse ou se bat.

**À faire.**
- Humeur d'une bande tirée à graine fixe (cruauté, détermination, 0 à 100), infléchie par le régime (crime, misère, poigne).
- Bande cruelle : le combat s'ouvre, avec la surprise. Sinon : racket, une part de la bourse selon l'humeur.
- Réponse écrite : payer (la part quitte la bourse, la bande s'en va), attaquer (combat), refuser ou passer (bande déterminée : combat ; hésitante : Intimidation contre un DD, réussie elle recule). Bourse vide : un refus.
- La route ne repart pas tant que la bande attend ; la narration sait qu'elle attend et ne répond pas à la place du joueur.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] À graine égale, la même bande fait le même premier geste ; sur 200 bandes, il y a des attaques et des rackets.
- [x] Payer retire la part exigée et fait partir la bande ; refuser devant une bande déterminée ouvre le combat.
- [x] Une bande hésitante recule devant une Intimidation réussie.

**Dépend de.** V3.2-227.

**Ce qui a été fait.**
- `src/core/voyage/brigands.ts` (pur, testé) : `humeurDeLaBande`, `premierGeste` (cruauté ≥ 70 : attaque), `partExigee` (un quart à toute la bourse), `ddPourLesFaireReculer` (détermination ≥ 55 : jamais ; sinon DD 10 + détermination/10), `reponseAuRacket` (lecture du texte).
- `scene.voyage.racket` garde l'humeur et les brigands jusqu'à la réponse ; `src/server/services/racket.ts` applique la réponse ; `ouvrirLeCombat` sorti de `embuscade.ts` pour servir aux deux.
- La nuit, des brigands attaquent toujours un campement endormi (V3.2-229).
- Écart : un texte qui parlemente sans payer ni refuser laisse la bande attendre ; pas de marchandage du montant.
