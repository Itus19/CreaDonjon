# ☑ V4-309 — Les voix : un zozotement, un bégaiement, une voix qui porte se lisent dans les répliques · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §9 · ADR 0198.

**Objectif.** Demande de l'auteur (30 décembre) : des gens qui zozotent, qui ont un cheveu sur la langue, et que cela se voie dans le texte. Une fois le ticket fait, une façon de prononcer est un trait de la personne, et un filtre récrit ses répliques : « Ze vous zure que z'ai rien vu », « J-je… je sais pas », « PAS ICI » pour qui crie.

**À faire.**
- **Lignes directrices d'abord (Fable)** dans `specs/plume-du-moteur.md` : la liste fermée des façons de prononcer (zozotement, chuintement, bégaiement, nasillement, voix qui porte, murmure, mots mangés, débit haché), la règle d'écriture de chacune, et la limite de lisibilité (au plus un mot touché sur trois, jamais un nom propre ni un chiffre).
- `src/core/plume/voix.ts`, pur, tests d'abord : un filtre par façon, appliqué **seulement** au texte entre guillemets d'une réplique, après l'accord, à graine fixe (un bégaiement ne tombe pas sur chaque mot).
- Le trait se tire une fois à la création de la fiche, comme les autres traits (rare : la plupart des gens n'en ont pas), et se range avec la façon de parler (`speech` de la psyché). S'arrêter et demander si le schéma du bloc doit changer d'une façon que `docs/SCHEMA.md` ne prévoit pas.
- Un réglage de la partie : voix écrites « marquées », « légères » ou « non » (la réplique reste alors nette, et la façon se dit en une incise : « dit-elle en zozotant »). Pour la lisibilité et les lecteurs d'écran.
- La façon de parler s'apprend comme le reste : dite la première fois qu'on entend la personne (ADR 0144).

**Sous-tâches Haiku** : passer cent répliques par chaque filtre et relever celles qui deviennent illisibles.

**Critères d'acceptation**
- [x] Une personne qui zozote zozote dans toutes ses répliques, et jamais dans le récit autour (test).
- [x] Aucun filtre ne touche un nom propre, un chiffre ni un nom de sujet de conversation (test).
- [x] Au réglage « non », le texte de la réplique est intact et l'incise dit la façon (test).
- [x] La même réplique rejouée donne le même texte.

**Dépend de.** V4-229 (fait). V4-304 pour l'incise ; le filtre peut partir avant.

**Ce qui a été fait** (30 décembre 2026, aucune migration).
- **Les huit voix** : `src/core/plume/voix.ts` (pur) et ses mots dans `src/i18n/plume/voixFr.ts`. Les noms, les nombres et les sujets sont mis à part avant tout filtre.
- **Le trait** : un champ facultatif `voice` dans `personality.speech`, sans changement de version du bloc, comme `motive` ou `routine` avant lui. Tiré avec la façon de parler, douze personnes sur cent. Une esquisse garde sa façon de parler et sa voix en devenant une fiche (avant, elles se retiraient sous le nouvel identifiant). Le générateur de PNJ du MJ en tire une aussi, et le bloc Personnalité la montre et la change.
- **Une personne déjà entendue** avant ce ticket reste sans voix particulière : sa façon de parler était déjà écrite.
- **Le réglage** : « Les voix dans les répliques », dans Le récit, à la création et en cours de partie. V4-316 pourra le déplacer.
- **L'incise** est une phrase sans accord après les guillemets, « C'est dit en zozotant. », parce que le genre de la personne n'est pas connu à cet endroit avant V4-305.
- **Lignes directrices** : `specs/plume-du-moteur.md` §9, complétée dans le même fil que le code.
