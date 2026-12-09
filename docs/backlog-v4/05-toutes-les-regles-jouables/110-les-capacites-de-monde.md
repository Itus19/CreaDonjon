# ☐ V4-110 — Les capacités de monde · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Catalogue : [briques-de-regles.md](../../briques-de-regles.md)

**Objectif.** Septième du classement de V4-54, environ 85 règles, surtout des espèces, des objets et des états. Une partie de ce qu'une règle accorde n'est ni un jet ni un nombre : respirer sous l'eau, tomber lentement, marcher sur l'eau, se reposer en quatre heures (Transe), se cacher derrière une créature plus grande, ne rien entendre (Assourdi). Le moteur sait lire les sens et les vitesses spéciales, pas ces capacités : la survie, le voyage, la scène et la perception les ignorent. Une fois le ticket fait, une capacité de monde est une étiquette fermée que ces systèmes lisent.

**À faire.**
- **Lire d'abord** : `docs/briques-de-regles.md` (les lignes des briques du ticket, §1, et la règle des trois, §4), `specs/editeur-de-fiche.md` §2, l'ADR de V4-61, `.claude/rules/noyau.md`.
- **Noyau pur, tests d'abord** (`src/core`). Les dés viennent du serveur, le moteur arbitre, l'IA raconte (règle 8, ADR 0148). Une brique est de la donnée Zod dans le vocabulaire commun, jamais un champ propre à une fiche (`specs/editeur-de-fiche.md` §2.4).
- **E12, la capacité de monde** : une cible de modificateur de plus, dans une liste fermée (pas de texte libre) : `breathe.water`, `fall.slow`, `walk.water`, `rest.trance`, `hide.behind_larger`, `hearing.none`, et la suite au troisième cas concret. Chacune a **un** lecteur : la noyade et la chute (`survival.ts`, V4-92), le repos (`restEffects.ts`, `sleepRest.ts`), la discrétion (V4-90), la perception (`perception.ts`).
- Ne pas faire ici : les déplacements spéciaux (grimper, nager, voler : V4-91), les dangers du milieu (V4-92). Ce ticket pose les étiquettes et les branche aux lecteurs qui existent ; les autres s'y brancheront.
- Exemples à faire passer en test : Transe, Anneau de feuille morte, Cape de la raie manta, Discrétion naturelle, Assourdi.

**Sous-tâches Haiku** : relever dans les traits d'espèce et les objets magiques du SRD les capacités de ce genre, pour fixer la liste.

**Critères d'acceptation**
- [ ] Une créature qui respire sous l'eau ne se noie pas ; une chute avec Anneau de feuille morte ne blesse pas.
- [ ] Un elfe termine son repos long en quatre heures.
- [ ] La liste des capacités est fermée et chacune a un lecteur testé.
- [ ] Chaque brique du ticket a ses tests dans `src/core`, sur des règles du SRD.
- [ ] `docs/briques-de-regles.md` : les briques passent à « existe », leur ticket est retiré de la colonne ; `docs/couverture-srd.md` régénéré ne baisse pas.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-61. S'accorde avec V4-90, V4-91 et V4-92, qui en lisent une partie.

**Ce qui a été fait** (à remplir à la clôture).
