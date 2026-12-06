# ☑ V3.2-13 — L'attitude **perçue** des présents arrive à l'écran · `M` · sans modèle IA — **conçu le 25 novembre (ADR 0111)**

Thème : [03-colonnes](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Demandé le 25 novembre**, avec une précision qui fait tout le ticket : ce que l'écran montre est **la perception du joueur**. Un PNJ peut ne pas ressentir ce qu'il montre, et tromper le joueur.

**Aujourd'hui** : `SceneView.present[].disposition` et `sketches[].disposition` existent mais **rien ne les écrit**. Les attitudes réelles vivent dans `entity_attitudes.axes` (sept axes, bandes nommées, `specs/psyche-pnj.md` §3), mais rien ne dit ce qu'un PNJ **laisse voir**.

**À trancher par l'ADR.**
- **Où vit la façade.** Une attitude affichée distincte de l'attitude réelle : seconde série d'axes par paire, champ « feint » sur le bloc `relationship`, ou dérivation (perçu = réel sauf dissimulation déclarée). Toute option qui touche au schéma passe par une migration nouvelle et `docs/SCHEMA.md` (règle 14) : **s'arrêter et demander** avant de l'écrire.
- **Ce qui part au client.** Seulement la bande perçue d'amitié (et d'attirance, voir plus bas), en mots, jamais le nombre (`specs/psyche-pnj.md` §1.5). La vraie valeur, quand elle diffère, ne quitte jamais le serveur (règle absolue 5) — pas même dans un champ inutilisé du JSON.
- **L'attirance.** Décision de l'auteur, le 25 novembre : comme le reste, le cercle rose montre ce que le PNJ **laisse voir** en réaction aux actions du personnage, et n'apparaît que lorsque c'est pertinent (le PNJ a montré de l'attirance). Les romances sont **activées par défaut dans tous les mondes**, ce qui corrige la recommandation de `specs/psyche-pnj.md` §3 (« visibilité `gm` par défaut ») : l'ADR met la spécification à jour. Un monde peut toujours la désactiver.
- **Ce que reçoit le modèle** (règle 11). Pour jouer une tromperie, le narrateur doit-il connaître l'attitude réelle ? Si oui, sous quelle consigne, pour qu'il narre la façade sans la trahir (même fuite que `known_as`, §3).
- **Les esquisses** (V3-C2) : un personnage sans fiche a-t-il une attitude perçue, et d'où vient-elle (tirage à graine fixe, ADR 0104) ?
- **Quand la perception change** : qui l'écrit (moteur, proposition de l'IA validée, règle 9), et le signal de deux crans ou plus déjà prévu par la spécification.

**Lien** : V3.1-227 (les inconnus dans Présents) tranche ce qu'un présent non découvert montre ; les deux ADR doivent rester cohérents.

**Décidé le 25 novembre (ADR 0111)** : une seconde série d'axes par paire (`entity_attitudes.shown_axes`, `attitude_events.shown_deltas`, migration `20261125150000`). L'écran lit déjà la façade ; l'écrire et la donner au narrateur est V3.2-15.

**Critères d'acceptation (de la conception)**
- [x] ADR écrit ; tickets prêts découpés (V3.2-14, V3.2-15).
