# ☑ V3.2-118 — La durée d'un sort se décompte en combat · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

Trouvé en faisant V3.2-97 : un état imposé par un sort de concentration (Immobilisation de personne) ne tombe aujourd'hui qu'avec la concentration. La durée de la fiche (« Concentration, up to 1 minute ») n'est pas décomptée.

- Lire la durée du sort (`spell_casting.duration`) en rounds (1 minute = 10 rounds, 10 minutes = 100) et la poser sur l'effet durable (`remainingRounds`) que `castSoloSpell` crée. La bascule de tour la décompte déjà (`expireFeatureEffects`).
- Le jet de sauvegarde répété en fin de tour, quand la fiche le prévoit (Immobilisation de personne : Sagesse à la fin de chaque tour de la cible), passe par `repeatSave`, qui existe déjà (V3.1-195).

**Critères d'acceptation**
- [x] Tests du noyau : la durée lue en rounds ; un effet d'une minute part après 10 rounds.
- [x] Un PNJ immobilisé qui réussit sa sauvegarde de fin de tour est libéré.

*Fait le 29 novembre.* `spellDurationRounds` (1 minute = 10 rounds) pose la durée sur l'effet tenu par la concentration ; le round solo, que personne ne bascule à la main, fait maintenant ce que fait la bascule de la table (`finDuRoundSolo`) : les sauvegardes refaites des PNJ à la fin de leur tour, puis le décompte au début du tour du personnage. La sauvegarde refaite se déclare dans `data/srd/spell-targets.json` (`repeat_save: "turn_end"`, Immobilisation de personne et de monstre), posée sur l'effet à l'import ; elle prend effet à la prochaine réimportation du SRD. En plus : un PNJ paralysé, étourdi, inconscient, pétrifié ou neutralisé ne joue plus son tour (`empecheDAgir`) — il attaquait encore.
