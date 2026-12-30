# ☐ V4-287 — Concevoir l'information et la parole : qui dit quoi, qui le contrôle, ce qu'on a le droit de dire · `M` · sans modèle IA · Modèle conseillé : Fable

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Relecture du 30 décembre, voulue par l'auteur. Le moteur fait voyager les nouvelles par les routes (V4-46), garde la version de chaque peuple (V4-45), fait courir la rumeur sur le personnage (`specs/reputation.md`), et cache des événements sous un régime dur (`specs/vie-du-monde.md`). Personne ne **tient** la parole : ni censure, ni propagande, ni crieur, ni prêche. Une fois le ticket fait, une spec le pose.

**Déjà là, à reprendre et non à refaire** (vérifié le 30 décembre). Les nouvelles et leur retard (V4-46, `worldgen/nouvelles.ts`) ; les récits de chaque peuple et les conteurs (V4-45) ; la réputation, les hauts faits, la rumeur qui grossit, se déforme et précède le personnage, les surnoms (V3.2-165 à 170, `src/core/reputation/`) ; ce que chaque PNJ sait (`npc_knowledge`) ; les façades ; l'emprise du régime. Aucun mot de censure ou de propagande dans le noyau.

**À concevoir.**
- **Les voix d'une ville** : le crieur du pouvoir, le prêche, le marché et la taverne, les colporteurs et les bardes, les lettres et les livres, les placards sur les murs, les théâtres. Qui tient chacune (un groupe de V4-276), et qui l'écoute.
- **Ce que le pouvoir fait de la parole** : laisser dire ; interdire un sujet, un livre, une langue, un culte ; faire dire (annonces, fêtes, récits officiels, statues) ; surveiller (délateurs, lettres ouvertes). Déduit de l'emprise, de la légitimité et du régime.
- **Ce que cela change** : quelle version d'un fait arrive au personnage et par quelle voix ; l'écart entre ce qui se dit et ce qui se pense (Kuran), qui nourrit la bascule soudaine de V4-276 ; le retard et la déformation d'une nouvelle ; ce qu'une rumeur sur le personnage devient sous un pouvoir qui le sert ou le craint ; ce qu'il risque à dire une chose (lien avec la loi du lieu, V4-47, et l'envers de la loi, V4-282).
- **Ce que le personnage peut faire** : faire courir un bruit, payer un crieur ou un barde, placarder, démentir, faire taire ; cela passe par des faits qui pèsent (V4-220), jamais par un texte de l'IA.
- **Garde-fou** : le moteur garde toujours le fait vrai ; les versions sont des vues calculées (c'est déjà la règle de V4-45).

**À lire.** Kuran ; Scott (texte public et texte caché) ; Darnton (comment une nouvelle circulait à Paris avant les journaux) ; Eisenstein et ses critiques sur l'imprimé. **Jeux** : Dwarf Fortress (rumeurs et récits), Crusader Kings 3 (secrets et scandales), Papers Please et Orwell pour la surveillance vue d'en bas.

**Règles communes** ([contexte](00-contexte.md), « Cohérence entre les conceptions »). L'inventaire d'abord. Aucun axe de mœurs nouveau : on lit les valeurs de V4-269 et les groupes de V4-276. Tout naît de l'histoire, avec une cause au journal. Chaque effet porte sa source vérifiée ou « choix maison » ; les références sont citées de mémoire. Aucune couche nouvelle (V4-261) ; rien de stocké qui se recalcule (règle 16). Les contenus durs suivent les réglages de la partie.

**À rendre.** Une section de spec, le catalogue fermé, ce que le personnage en voit et peut en faire, et le découpage du code en tickets (numéros libres à ce moment-là ; ils attendent le banc V4-262).

**Ajout du troisième passage (30 décembre).** La langue comme barrière : une nouvelle, une affiche ou une rumeur ne passe que vers qui la comprend ; les interprètes et les langues de commerce (posées par V4-269).

**Critères d'acceptation**
- [x] Les voix d'une ville et qui les tient forment un catalogue fermé.
- [x] Un même fait arrive au personnage en deux versions selon la ville et la voix, et le fait vrai reste au journal (règle écrite pour un test).
- [x] Nouvelles, récits des peuples et réputation sont repris, pas doublés.
- [x] Chaque effet porte sa source ou « choix maison » ; aucune couche nouvelle.

**Dépend de.** V4-276. À lire avec V4-282.

**Ce qui a été fait** (30 décembre, Fable ; le ticket se ferme quand l'auteur a validé).
- `specs/societes.md` §9 : sept voix fermées (crieur, prêche, marché, colporteurs, lettres, murs, théâtre), chacune avec qui la tient, son public, sa langue et sa vitesse.
- Le régime de la parole d'un État en trois axes déduits (taire, faire dire, surveiller), six sujets interdits, un seul délit de plus (`sedition`).
- Cinq biais ; la version entendue compose la déformation de la distance, qui existe, et le biais de la voix. La règle écrite pour un test : deux voix, deux phrases, le même fait au journal, rien d'écrit.
- Le dit et le pensé (la cascade de §6.8 vue d'en bas) ; la rumeur sur le personnage selon que le pouvoir le sert ou le craint ; sept gestes par des faits qui pèsent ; le risque de dire ; la langue comme barrière.
- Deux faits de bout en bout. ADR 0207 (proposée). Le code : V4-346, V4-347, V4-348.
- **Sources.** Kuran et Scott relus ce jour par leurs résumés (§6.13). Darnton, Eisenstein et les jeux : de mémoire. Listes, tables et prix : choix maison.
- **Limites dites.** Rien n'est codé ni mesuré. La censure et la propagande n'ont volontairement aucun effet direct sur la stabilité : elles changent ce qu'on entend et quand.
