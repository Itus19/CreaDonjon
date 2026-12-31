# ☑ V5-23 — Saisir le ruleset des règles sans classes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Les listes du document de conception deviennent des fiches du ruleset de l'auteur. Une fois le ticket fait, une partie peut choisir ces règles.

**À faire.**
- Charger le skill `saisir-regles`. Un ruleset `personal_reference` hérité, **sans fiche de classe** (profil `sans_classes`).
- Les compétences par famille, les paliers, les 41 dons et 39 tares, les 22 origines et les foyers, les mélanges, la table des coûts : en base ou dans `data/personnel/`, jamais dans un fichier suivi par Git.
- Les espèces comme lots de dons et de tares. Montrer les fiches à l'auteur famille par famille (esquisses : un exemple simple et un exemple complexe).
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Le profil déduit du ruleset est `sans_classes`.
- [x] Chaque famille a été montrée à l'auteur avant d'être saisie en entier.

**Dépend de.** V5-21, V5-22, V5-25.

**Ce qui a été fait** (31 décembre 2026).
- Les listes du document de conception sont devenues un fichier de 212 fiches (81 compétences avec leurs techniques, 28 techniques maison, 41 dons, 39 tares et Prodige, 22 origines), rangé dans les fichiers du projet, jamais dans Git. Chaque fiche passe son schéma, et chaque origine fait naître quelqu'un.
- L'import « créer un ruleset personnel » lit deux champs de plus : `retire` (les fiches héritées dont le jeu ne veut plus : les classes, sous-classes et historiques du SRD) et `patches` (un bloc hérité retouché : les dons de chaque espèce). L'export les rend ; avant, un jeu exporté puis importé retrouvait ce qu'il avait retiré. Une retouche impossible est écartée avec sa raison.
- Le ruleset naît quand l'auteur importe le fichier depuis son compte (Règles actives) : rien n'a été écrit en base par une session. Sans classe et avec des compétences, son profil est `sans_classes` (`profilDuRuleset`).
- Les familles ont été montrées dans le document de conception, que l'auteur a validé dans ses grandes lignes ; les choix pris ici (style de combat de chaque arme, un don par espèce, biens et train de vie des origines) se corrigent sur les fiches.
- Limites : 37 dons et tares et 17 techniques maison ne sont que du texte, faute de brique ; la langue étrangère (V5-48) et la Ferveur (V5-34) manquent à trois origines ; la table des coûts et les mélanges attendent leur forme (V5-30, V5-31) ; les foyers sont dans le noyau depuis V5-25.
