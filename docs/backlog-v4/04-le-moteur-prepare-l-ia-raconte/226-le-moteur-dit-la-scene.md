# ☐ V4-226 — Le moteur dit la scène : des gabarits variés à la place du journal brut · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Sans récit (V4-225), le lieu se décrit par le même texte à chaque passage et les faits tombent en liste. Une fois le ticket fait, le moteur compose lui-même un court texte de scène à partir de gabarits, à la manière de Dwarf Fortress : plusieurs tournures par fait, choisies à graine fixe, accordées à l'heure, à la météo, au lieu et à ce que les présents font. Moins romancé qu'une IA, moins sec qu'un journal.

**À faire.**
- **Lignes directrices d'abord (Fable)** : une section de `specs/moteur-de-jeu.md` qui fixe le ton, la longueur (deux à cinq phrases par tour), la liste des sortes de phrases (arrivée, ambiance, ce que fait un présent, départ, passage du temps) et la règle d'accord en français (genre, élision, nom déjà dit remplacé par une tournure épicène).
- Dans `src/core`, tests d'abord, module pur : un fait typé entre, une phrase sort. La graine est (partie, tour, fait) : rejouer le tour redonne la même phrase. Une tournure n'est pas reprise deux tours de suite.
- Les gabarits sont des libellés : ils vivent dans `src/i18n/`, jamais dans le noyau.
- Commencer par la scène hors combat (arrivée, présents de V4-21, météo, heure). Les faits de combat gardent leurs phrases actuelles : ils sont déjà lisibles.
- Ce texte ne remplace pas les faits : il les précède. Il n'est jamais relu comme une donnée (ADR 0148, point 4), et un gabarit ne dit rien que le moteur n'ait décidé.
- Le même texte peut servir de repli quand le modèle ne répond pas, aux autres crans.

**Sous-tâches Haiku** : compter les tournures par sorte de phrase ; planche du catalogue si le fil change.

**Critères d'acceptation**
- [ ] Le même tour rejoué donne le même texte (test).
- [ ] Dix arrivées dans le même lieu à des heures et des temps différents donnent au moins six textes distincts (test).
- [ ] Aucune phrase ne nomme un présent que le personnage ne connaît pas, ni un détail caché (test, règle 5).
- [ ] Les accords tiennent sur un jeu de noms féminins, masculins, neutres et à voyelle initiale (test).

**Dépend de.** V4-225 ; V4-21 pour ce que font les présents.

**Ce qui a été fait** (à remplir à la clôture).
