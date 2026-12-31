# ☑ V4-390 — La violence dite sans fard : où le coup porte, ce qu'il laisse, les morts que l'on trouve · `L` · sans modèle IA · Modèle conseillé : Opus (tournures : Fable, dans V4-314)

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §12 · V4-313 (le combat raconté) · V4-386 (la blessure dit qui et comment) · ADR 0198.

**Objectif.** Demande de l'auteur, 31 décembre 2026 : un récit réaliste, pas édulcoré, réglable. « Il se fait trancher la gorge devant toi », « tu remarques un cadavre, le ventre ouvert ». Aujourd'hui la plume n'a que quatre fins de phrase sanglantes, et une règle lui interdit de nommer une partie du corps, parce que rien dans l'état du jeu ne dit où le coup porte. Une fois le ticket fait, le moteur le dit, et la plume peut l'écrire au ton réglé.

**Déjà là.** Le réglage « Récit » : `violence_crue`, `ton_violence` (`modest`, `romantic`, `raw`), `style_violence` ; seul `violence_crue` atteint la plume (condition `crue`, lot `blesse-crue`). La gravité (`part_pv`), le type de dégâts, le coup critique, la chute et la mort sont des faits typés (V4-313). Les rencontres et les lieux d'aventure (V4-43) posent des morts sans les décrire.

**À faire.**
- **Où le coup porte.** Pour un coup grave, critique ou mortel, le noyau tire à graine fixe une zone du corps, d'après la forme de la créature (sa fiche : pattes, ailes, queue), l'arme et le type de dégâts. C'est un fait typé de plus, jamais une règle : aucun malus n'en découle tant qu'une règle de blessure durable ne le demande pas. La règle d'écriture « aucune partie du corps » devient « aucune partie du corps que le fait ne donne pas ».
- **La mise à mort.** Le coup qui tue a sa propre tournure, d'après l'arme, la zone et la gravité. Une chute reste une chute : seul le fait `mort` tue.
- **Ce que le coup laisse.** Une blessure grave se revoit : à la première vue (V4-320) et à la revoyure, tant qu'elle n'est pas soignée. Une cicatrice si V4-41 ou une règle la garde ; sinon rien d'inventé.
- **Les morts que l'on trouve.** Un cadavre dans un lieu se décrit d'après ce qui l'a tué (le fait d'origine, ou la cause tirée par V4-43), depuis quand, et ce qui est visible. Le voir tuer devant soi est un fait de scène, avec ses témoins.
- **Le réglage.** Trois crans pour la plume, sur `ton_violence` : `modest` dit l'issue sans le détail ; `romantic`, le ton d'aujourd'hui ; `raw` nomme la plaie, le sang, ce qui s'ouvre. `violence_crue` éteint force le premier cran. L'écran des réglages de la plume (V4-316) montre un exemple par cran.
- Le même réglage vaut pour les thèmes durs que la plume raconte déjà (maladie, faim, torture d'une loi de ville) : recenser, puis brancher.

**Critères d'acceptation**
- [x] Un coup mortel à l'épée et un coup mortel à la masse ne donnent jamais la même zone ni les mêmes mots au cran cru (test).
- [x] Aucune tournure ne nomme une partie du corps que la créature n'a pas (test sur un serpent, un oiseau, une vase).
- [x] Les trois crans donnent trois textes pour le même coup ; réglage éteint, jamais de sang ni d'organe (test).
- [x] Un cadavre trouvé se décrit d'après sa cause, et la deuxième visite ne le redit pas (test).
- [x] La page de lecture a un combat à chaque cran.

**Ce qui a été fait** (31 décembre 2026, aucune migration)

- **La zone** (`src/core/plume/anatomie.ts`). Neuf formes de corps, lues sur la fiche (nom, puis type) ; pour chacune, les zones d'un coup mortel et celles d'un coup grave, par type d'arme. La lame et la masse n'ont aucune zone mortelle en commun. La zone n'est pas écrite dans le fait : elle se recalcule du coup, à graine fixe (règle 16), et donne donc la même réponse au récit et sur le corps retrouvé. Une vase, une nuée ou une forme inconnue n'ont pas de zone : la plume dit seulement « le corps lacéré ».
- **La mise à mort.** Quand la plaie est connue, la chute la dit toujours (« Il s'effondre, le poitrail transpercé »). Le personnage et les siens, qui se relèveront peut-être, tombent sur une blessure grave et non mortelle ; la zone mortelle attend le fait `mort`.
- **Ce qui reste.** À la fin d'un combat, la scène garde les corps et les blessures graves (`scene.blessures`, 24 au plus, 40 jours). Un blessé montre sa plaie à la première vue et à la revoyure, tant que ses points de vie sont à la moitié ou moins. Un corps se décrit une fois, d'après sa cause et son âge ; en ville, on l'emporte dans la journée. Pas de cicatrice : aucune règle n'en garde.
- **Les lieux d'aventure.** Un lieu tenu par des monstres, des morts, des brigands ou une vase garde un corps une fois sur deux, tué par ce qui l'occupe.
- **Les crans.** `cranDeViolence` lit `ton_violence` ; `violence_crue` éteint vaut `modest`. L'écran des réglages montre le combat d'exemple au cran choisi.
- **Les thèmes durs.** Recensés : seules la peine publique et la faim d'une ville (`violenceEnVille.ts`) et les événements du jour (`events.ts`) avaient une version crue. Leur ton `modest` les tait maintenant, comme en combat. Les usages qu'une crise a laissés suivent `themes_durs` depuis V4-241 : rien à y changer.

Le combat raconté lit deux requêtes de plus quand un coup grave est à montrer, et rien au cran sobre (`docs/QUOTAS.md`).
