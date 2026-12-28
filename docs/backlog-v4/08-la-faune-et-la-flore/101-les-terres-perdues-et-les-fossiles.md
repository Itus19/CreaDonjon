# ☑ V4-101 — Les terres perdues et les fossiles · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [08-la-faune-et-la-flore](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Choix de l'auteur (9 décembre 2026) : les dinosaures du SRD ne vivent que dans des terres perdues, et des fossiles affleurent dans certains coins. Une fois le ticket fait, un monde peut cacher une région où vivent encore ces bêtes, et le personnage peut trouver leurs os ailleurs.

**À faire.**
- **Les terres perdues** : à la création du monde, un tirage à graine fixe marque zéro, une ou deux régions isolées (île, vallée fermée, plateau) d'après le relief ; aucune carte fixe. Le tricératops, le tyrannosaure et le plésiosaure n'entrent que dans leurs rencontres (V4-78).
- **Les fossiles** : des sites tirés à graine fixe d'après le relief (falaises, carrières, déserts, berges). On y trouve des os en fouillant (Investigation ou Nature, DD choisi par le moteur) ; un fossile est un objet, lourd, qui se vend aux connaisseurs (V4-102).
- **Dans l'histoire** : un peuple voisin d'un site a une légende qui l'explique, dragons ou géants (`src/core/worldgen/history/legendes.ts`), et parfois un nom de lieu. Le personnage peut entendre la légende avant de voir les os.
- Le wiki de la partie : le site, la légende, et ce que le personnage en a compris.

**Sous-tâches Haiku** : libellés.

**Critères d'acceptation**
- [x] Sur vingt graines, certains mondes ont des terres perdues et d'autres non ; aucun dinosaure n'apparaît hors d'elles (test).
- [x] Chaque monde a quelques sites de fossiles, placés d'après le relief (test).
- [x] Un site de fossiles voisin d'une ville donne une légende à son peuple (test).

**Dépend de.** V4-78 pour les rencontres ; V4-102 pour la vente.

**Ce qui a été fait** (28 décembre 2026, sans migration).
- **Les terres perdues** : `src/core/nature/terresPerdues.ts`. Les sept dinosaures du SRD n'y vivent que là : rencontres de la route et de la nuit, traces, traque.
- **Les fossiles** : `src/core/nature/fossiles.ts` place les sites d'après le relief ; `src/server/services/fossiles.ts` joue le geste (fouiller, demander, étudier, montrer). L'os est un objet du sac, lourd, vendu aux connaisseurs de V4-102.
- **La légende** : chaque peuple voisin a son explication et parfois un nom de lieu ; on l'entend en demandant les vieilles histoires, avant d'avoir rien vu, et l'on sait ensuite où creuser.
- **Le wiki de la partie** : le bloc « Trouvailles » du lieu garde l'endroit, la légende et la bête une fois comprise, dans la forme de l'encart de magie ; rien de neuf à esquisser.

**Choix maison** : les parts et les seuils, les DD, les poids et les prix (25, 75, 200 po). Règles dans la spec, §3.9, à relire par Fable.

**Un écart.** Les légendes des os se calculent à la demande, à côté de `legendes.ts` : la chronique du monde n'en garde rien, et les mondes déjà créés en ont aussi.
