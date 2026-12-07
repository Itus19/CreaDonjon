# ☑ V3.2-231 — La narration raconte le chemin sans rien en décider · `S` · **avec modèle IA** · Modèle conseillé : Opus

Thème : [21-voyages](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Le récit d'un tour de route parle du paysage, du temps, de la fatigue et de l'imprévu, sans inventer de durée, d'arrivée ni d'incident.

**À faire.**
- Contexte du tour : tronçon, terrain et biome, rythme, heures marchées, météo, halte, imprévu tiré et ses faits.
- Consigne : raconter l'ellipse du jour en quelques phrases, s'arrêter sur l'imprévu ; jamais d'arrivée si le moteur ne l'a pas dite.
- Les détails de décor proposés deviennent des esquisses de la page de la route.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Avec le modèle local, un tour de route sans imprévu raconte la journée et finit à la halte. *Suivi en fin de V4, dans « Vérifications de l'auteur ».*
- [x] Le schéma de sortie n'a aucun champ de durée ou de destination libre.

**Dépend de.** V3.2-225, V3.2-226.

**Ce qui a été fait** (code livré, reste la vérification avec le modèle local).
- `src/core/voyage/recit.ts` : `ligneDeRoute` (tronçon, terrain, rythme ou navire, km restants, halte du soir ou de la nuit, imprévu tiré) et `ROAD_INSTRUCTION` (raconter en accéléré, finir sur l'imprévu ou la halte, jamais d'arrivée, de durée ni d'incident inventés).
- Contexte du tour : balise `en-route` (des noms de la carte, donc encadrés), consigne hors balise ; la météo de la route vient déjà de V3.2-228.
- `narrationScene.ts` : un tour de route n'ajoute pas l'`elapsed` de la narration au temps déjà compté par le moteur.
- Schéma de sortie inchangé : `elapsed` reste une liste fermée d'une heure au plus, `move_to` est borné aux lieux accessibles (aucun pendant un voyage).
- Décor : la scène est posée sur la page de la route, donc un `world_note` (aspect recit) s'y range, relu par un humain, plutôt qu'une esquisse nouvelle.
- Non vérifié : le premier critère demande le modèle local, injoignable depuis ce fil.
