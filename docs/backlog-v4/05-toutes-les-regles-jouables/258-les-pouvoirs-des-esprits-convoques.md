# ☐ V4-258 — Les pouvoirs propres des esprits convoqués · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Né de la clôture de V4-247 (29 décembre 2026). Les huit sorts de convocation du Manuel appellent leur esprit, qui a son profil et attaque. L'esprit féerique et l'esprit aberrant jouent aussi leurs pouvoirs ; les cinq esprits artificiel, céleste, élémentaire, fiélon et mort-vivant gardent des traits, des réactions et des effets de touche qui ne sont que du texte. Une fois le ticket fait, chacun se joue, en solo comme à la table.

**À faire.**
- **Lire d'abord** : V4-121, V4-123, la fin de V4-197 (Convocation d'aberration, Foulée féerique), `convocation.ts`, `auraALaTable.ts`, `soloConvocations.ts`. Les textes exacts sont dans la base, jamais dans Git.
- **Vérifier avant de coder** ce qu'une brique de monstre joue déjà par le nom ou le texte du trait (Tactique de meute, Résistance à la magie), et le relire sur une créature convoquée.
- **Au début du tour d'une créature proche** : deux auras à sauvegarde, l'une qui empoisonne, l'autre qui ralentit et retire les attaques d'opportunité (`auraDeDebutDeTour` ne connaît que le tour de l'esprit et des dégâts).
- **En réponse à un coup** : des dégâts de feu à qui le frappe au corps à corps ou l'agrippe ; une réaction qui rend une attaque ou rapproche l'esprit.
- **À la touche** : Effrayé ; Paralysé si la cible est déjà empoisonnée ; des PV temporaires à un allié proche ; une téléportation de 9 m.
- **Une fois par jour** : un soin au contact.
- **À 0 PV ou à la fin du sort** : une explosion à sauvegarde autour de l'esprit.
- **Les déplacements et la vue** : traverser une ouverture étroite, traverser créatures et objets, voir dans les ténèbres magiques.
- **Le relevé** compte encore comme lacunes des actions déjà jouées (les Attaques multiples en formule, la Foulée féerique, la Régénération et l'aura de l'esprit aberrant) : le corriger pour qu'il dise vrai.

**Sous-tâches Haiku** : relancer le relevé de la variante et rendre la liste des lacunes d'esprits.

**Critères d'acceptation**
- [ ] Chaque pouvoir ci-dessus se résout par le moteur, en solo et à la table, dés du serveur.
- [ ] Le relevé de « DnD 2024 » ne montre plus de lacune sur les huit esprits.
- [ ] Aucun texte de règle hors SRD n'entre dans Git ; tests du noyau d'abord, sur des fiches inventées.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-121, V4-247.
