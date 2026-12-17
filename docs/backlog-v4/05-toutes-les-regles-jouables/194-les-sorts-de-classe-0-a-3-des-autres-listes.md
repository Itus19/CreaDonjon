# ☐ V4-194 — Les sorts de classe des niveaux 0 à 3 des autres listes · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Suite de V4-192, qui a rendu jouables les listes du paladin et du rôdeur. Le relevé SRD du 17 décembre (`docs/couverture-srd.md`) compte encore 91 sorts des niveaux 0 à 3 non jouables ou partiels, surtout dans les listes du barde (45/116), du clerc (47/107), du druide (59/111), de l'ensorceleur (61/130), de l'occultiste (25/67) et du magicien (79/214).

**À faire.**
- Écrire en briques (charge v2 de `data/srd/spell-effects-2024.json`, ou `playable-2024.json` pour une zone) les sorts des niveaux 0 à 3 qui restent, liste par liste, par ordre de manque.
- Les restes partiels du paladin et du rôdeur : Invocation d'animaux (Avantage du lanceur près de la meute), Lumière du jour (posée sur un objet, Ténèbres dissipées), Cercle magique (durée selon l'emplacement), Passage sans trace (pistage), Croissance d'épines (reconnaître le sol piégé).
- Ce qui manque au moteur se code dans le noyau d'abord, tests en premier, en réutilisant les briques ; une interface nouvelle passe d'abord par des esquisses.
- Après fusion : import des sorts (`--only=Spells`), relevé régénéré, Project status republié.

**Critères d'acceptation**
- [ ] Chaque liste traitée est jouable aux niveaux 0 à 3 (relevé de couverture), sauf ce que les Limites nomment avec son ticket.
- [ ] Tests du noyau d'abord ; `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-192, V4-193.
