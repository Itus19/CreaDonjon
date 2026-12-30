# ☑ V4-221 — La condition matérielle des gens : aisance, dette, faim, et ce qu'elle les pousse à faire · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [11-les-flux-et-les-ombres](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** La psyché d'un PNJ dit ce qu'il veut (pôles, aspirations, `specs/psyche-pnj.md`) ; rien ne dit ce dont il manque. Or c'est le manque qui pousse au vol, à la délation, à la contrebande, à s'engager dans une bande ou à partir. Une fois le ticket fait, chaque personne a une condition matérielle tirée de sa ville, et elle pèse sur ce qu'elle fait et sur ce qu'on peut obtenir d'elle.

**À faire.**
- **La condition** : un cran d'aisance (misère, pauvreté, juste assez, aisance, richesse), une dette éventuelle (et envers qui, V4-48), la faim quand la ville a faim, une dépendance (V4-218), un travail ou son absence. Tirée à la découverte, à graine fixe, d'après les classes de la ville (V4-39), son présent (famine, guerre, V3.2-195) et le métier ; elle bouge avec les événements de la ville et les faits de la partie.
- **Ce qu'elle pousse à faire**, par une liste fermée lue par le moteur : accepter un pot-de-vin, voler, dénoncer, rejoindre une bande (V4-216), partir (migrations), se vendre ou vendre un proche (V4-219), demander de l'aide au personnage. Elle teinte la routine (`specs/vie-du-monde.md` §4.3), l'attitude devant une offre d'argent, et les rôles des intrigues (une condition nouvelle dans `intrigues/gabarits.ts`).
- **Le personnage aussi** : son aisance se lit de sa bourse et de son train de vie (V4-97) ; les PNJ la jugent sur ce qu'ils voient (pas sur sa fiche, décision de l'auteur du 27 novembre).
- **Où la garder** : la condition d'une personne née au wiki est un état qui change ; dire où elle vit (bloc existant, état de jeu du PNJ) ; **s'il faut un bloc nouveau ou une migration, s'arrêter et demander**.

**Lignes directrices (Fable, 21 décembre).** Modèle commun : `specs/histoire-du-monde.md` §13.1, ADR 0182. Règles de construction : même spec, §12. Une formule est un point de départ, une cible de réglage un engagement.

*Spec.* `specs/vie-du-monde.md` §16.

*Le noyau.* `worldgen/condition.ts`, à côté de `lifeArchetype.ts` : `conditionDe(graine, archetype, ville, date)` rend `{ aisance, dette, faim, travail, dependance, statut }` ; `pression(condition)` rend 0 à 100 ; `pente(condition, psyche, genre)` dit si la personne cède, et `bonusDOffre(condition)` rend 0 à +5. Les chiffres : §16.2 et §16.3. Tout est pur, à graine fixe (`deriveSeed(graine de la personne, "condition")`). `ville` porte ce que le calcul lit : `misere`, famine en cours, richesse, part de consommateurs, part de personnes asservies, classes (V4-39) quand elles existent.

*Ce qui se garde.* Rien pour une condition tirée. Une **exception** quand la partie la change (un PNJ ruiné, payé, endetté, sevré, affranchi). Deux rangements, à proposer à l'auteur avant de coder : pour un PNJ né au wiki, un champ facultatif du bloc `personality` (du Zod) ; pour une personne calculée, une ligne de `life_agenda`, dont la colonne `kind` devrait alors gagner une valeur `condition`. **Cette seconde voie est une migration : s'arrêter et demander, avec le SQL complet.** Sans elle, la condition changée d'une personne calculée ne dure que le temps de la scène ; le dire dans le ticket si c'est le choix retenu.

*Les branchements.* La routine (`specs/vie-du-monde.md` §4.3) lit `travail` et `faim`. Le jet d'une offre d'argent reçoit `bonusDOffre` ; le moteur choisit toujours le DD. Les événements `hour` de vol et de dénonciation tirent leur auteur parmi les personnes dont la pente cède. Les intrigues : une condition de rôle `in_need` dans `intrigues/gabarits.ts`, lue comme les autres conditions.

*Le personnage.* `aisanceApparente(équipement visible, train de vie)` : ce que les PNJ voient. Jamais la bourse ni la fiche (décision de l'auteur du 27 novembre).

*Visibilité.* L'aisance se voit ; la dette, la dépendance et un statut caché passent par les découvertes, filtrées côté serveur (règles 5 et 6).

*Pièges.* La psyché garde le dernier mot : une ligne rouge ne cède jamais, quelle que soit la pression (test). La condition tirée dépend de la date de découverte : la figer à ce moment-là, sinon la même personne change de condition à chaque visite. Ne pas tirer la condition de mille personnes : seulement de celles qu'on matérialise.

*Tests en plus.* Même graine, même ville, même date : même condition. Une personne dont une ligne rouge interdit le vol ne vole pas à 100 de pression.

*Migration.* Peut-être une (voir « Ce qui se garde ») : demander avant.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Dans une ville en famine, la part de PNJ tirés dans la misère est plus haute qu'en temps normal (test).
- [x] Un PNJ endetté dans la misère accepte plus souvent un pot-de-vin qu'un PNJ aisé de même psyché (test).
- [x] Une intrigue peut demander un rôle « dans le besoin » et le trouver (test).

**Dépend de.** V4-39. Avec V4-48, V4-218, V4-216.

**Ce qui a été fait** (28 décembre 2026). Sans migration, et sans rien stocker de nouveau.

- **Le noyau** : `worldgen/condition.ts`. Le tirage donne à chaque personne un rang fixe, qui ne dépend que de sa graine et de son archétype ; la ville du jour (sa richesse, sa famine) décale ce rang. Une personne ne change donc de condition que si sa ville change : inutile de retenir une date de découverte.
- **Choix de rangement.** Aucun des deux rangements proposés n'a servi. La seule exception que la partie sait faire aujourd'hui, un PNJ ruiné, est déjà gardée par les intrigues : elle s'en relit (`intrigues/manque.ts`, règle 16). De même, qui a tenu un rôle « dans le besoin » garde ce manque, même une fois devenu une page.
- **L'argent offert** : à la pose d'une Influence qui offre de l'argent, la pression abaisse le DD de 0 à 5 et la note du jet le dit ; une ligne rouge refuse sans jet. Une menace n'est pas une offre.
- **Les vols** : le coupable d'un vol vu, et qui vole le personnage, se tire parmi les présents que le manque ou le métier y pousse ; à défaut, parmi les gens de passage ; jamais une personne d'ici que rien n'y pousse.
- **Les intrigues** : la condition de rôle `in_need`, et un trente-septième gabarit qui s'en sert, « La besogne du manque ».
- **La routine** des habitués : sans travail, on traîne dans la rue ; affamé, on est à la soupe du temple de 12 h à 14 h.
- **Le récit** : les deux présents les plus démunis, en secret du MJ (ce qui se voit, la dette cachée, ce que le manque pourrait leur faire faire). Le personnage est jugé à son train de vie vécu, jamais à sa bourse.

**Ce qui attend un autre ticket.** La dépendance (V4-218) pèse sur les personnes devant le personnage ; les intrigues et les vols, tirés pour toute la ville, l'ignorent. Rejoindre une bande est branché sur V4-216 depuis le 28 décembre (gabarit `l_appel_de_la_bande`). Partir, dénoncer et se vendre ne se lisent que dans le récit (aucun événement de dénonciation n'existe dans la table de la ville). Payer un PNJ ne change pas sa condition : aucun geste du jeu ne note aujourd'hui l'argent reçu par un PNJ. Les classes (V4-39) remplaceront les parts par archétype. Jamais essayé dans une vraie partie.
