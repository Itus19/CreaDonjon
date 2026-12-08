# ☐ V4-25 — Une phrase que le lexique ne lit pas : le moteur demande · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Quand le lexique ne lit pas une phrase, un appel au modèle la classe (`solo_classify`, ADR 0145, point 3). En local c'est un second appel, de dix à vingt secondes ou plus, avant même de savoir s'il faut un dé. Une fois le ticket fait, en rôle « conteuse », le moteur ne demande rien au modèle : il propose, la personne choisit.

**À faire.**
- **Choix de l'auteur d'abord** (note V4-15, §4, choix 2), puis **esquisses** : sous la barre, deux ou trois tests probables et « sans jet », en un geste.
- Dans `src/core`, tests d'abord : les candidats viennent des familles de verbes que le lexique connaît déjà, de la cible nommée (une serrure, un présent) et de ce qui est à portée. Une parole simple ou un regard ne propose rien : le tour se joue sans jet.
- Élargir le lexique d'après le corpus de classement (`src/core/ai/checkClassifyCorpus.ts`) : chaque phrase que le modèle classait bien et que le lexique peut apprendre.
- Le rôle complet garde l'appel au modèle.
- *Ajout du 8 décembre.* Si V4-29 montre qu'un petit modèle traduit vite et bien une phrase originale, la question à la personne devient le repli, et non le premier geste.

**Sous-tâches Haiku** : rejouer le corpus et compter les phrases lues sans modèle, avant et après.

**Critères d'acceptation**
- [ ] En rôle « conteuse », aucun appel `solo_classify` ne part (test).
- [ ] La part du corpus lue sans modèle, avant et après, dans le compte rendu.
- [ ] Une phrase sans action à risque se joue sans question.

**Dépend de.** V4-17.

**Ce qui a été fait** (à remplir à la clôture).
