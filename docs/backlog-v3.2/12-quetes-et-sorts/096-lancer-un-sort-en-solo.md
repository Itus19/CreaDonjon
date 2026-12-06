# ☑ V3.2-96 — Lancer un sort en solo · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [12-quetes-et-sorts](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- « Je lance Lumière sur mon bâton », « je soigne Mira avec Soins » : `intent.ts` reconnaît les sorts que le personnage peut lancer (`castableSpells`), par leur nom français, comme les armes aujourd'hui.
- Le moteur dépense l'emplacement (ou rien pour un sort mineur), demande le niveau d'emplacement s'il y a un choix, fait les jets (attaque de sort, sauvegarde de la cible avec le DD de la fiche, soins) avec le code de la fiche jouable (`characterActions.ts`), et tient la concentration.
- La narration reçoit le sort, sa cible et l'issue, comme pour une attaque. Un sort que la fiche ne permet pas (plus d'emplacement, pas connu) se refuse avec sa raison, sans tour perdu.
- Les sorts dont l'effet n'est pas encore jouable par le moteur (V3.1-132, l'avertissement des règles non jouables) se lancent quand même : emplacement dépensé, effet laissé au récit, et l'écran le dit.

**Critères d'acceptation**
- [x] Tests du noyau : nom de sort reconnu dans une phrase, sort inconnu ignoré, sort sans emplacement refusé.
- [x] Un repos long (V3.2-26) rend les emplacements.

**Sous-tâches Haiku** : libellés.

*Fait le 28 novembre.* Noyau : `spellCast.ts` (`spellGenre`, `slotLevelsAvailable`, `checkSpellCast`), lecture d'un sort dans `intent.ts` (`readSpell` : verbe d'incantation, forme explicite « avec Soins » / « le sort Soins », ou nom pour toute phrase ; le sort passe avant le verbe ordinaire, un nom au milieu d'une phrase ne lance rien), lexique `SPELL_CAST_VERBS_FR`. Serveur : `soloSpells.ts` (`loadSpellBook`, `castSoloSpell` : tous les refus avant le moindre dé, puis `rollSpellAttack` / `castSpell` de la fiche jouable, sauvegarde du PNJ avec sa fiche allégée, soins sur soi sans cible, combat ouvert par un sort de dégâts sur un présent, effet laissé au récit dit dans le fil) ; l'état de jeu relevé avant l'emplacement, pour « Annuler ce tour ». Écran : pastilles « Sort » et niveau d'emplacement. Les sorts entrent aussi dans l'avertissement « règle non jouable ». *Choix* : le serveur lance les dés d'un sort (comme les boutons de la fiche) ; les dés physiques pour un sort restent un suivi possible.
