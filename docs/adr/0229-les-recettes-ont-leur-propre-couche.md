# 0229 — Les recettes de sorts ont leur propre couche dans l'histoire (V5-38)

**Contexte.** Sans classes, les sorts connus viennent de l'histoire du monde (`specs/regles-sans-classes.md` §8.1). Le ticket les voulait dans la couche des savoirs de V4-344 (`reponses.ts`). Une ville n'y garde que huit traces, parmi une vingtaine de savoirs ; un jeu de règles compte plus de quatre cents sorts.

**Options.** Des traces de plus : elles chasseraient les lois et les savoirs, et la couche, déjà la plus surveillée, ralentirait. Des sorts tirés au présent d'après l'âge du monde, sans rien simuler : aucune ville n'aurait perdu ce que sa ruine garde. Une couche à part.

**Décision.**
1. Une couche `recettes`, tous les dix ans, avec sa graine. Elle lit la population, la magie et le ban ; aucune autre couche ne la lit, et elle n'écrit rien au journal.
2. Le monde porte son catalogue (`world.sorts` : clé, nom, coût), recopié du jeu de règles à la création, comme les espèces. L'état ne garde que des rangs dans ce catalogue.
3. Sans catalogue (magie des règles, monde d'avant, import sans jeu de règles), rien n'est calculé et l'histoire est la même à l'octet près.

**Conséquences.** Un sort ajouté au jeu de règles après la création n'entre pas dans l'histoire du monde. Une trouvaille ne se lit pas dans la frise : la page de sa ville la dit. Le pas des savoirs ne coûte rien de plus ; la couche nouvelle prend moins de 2 % du temps de l'histoire.
