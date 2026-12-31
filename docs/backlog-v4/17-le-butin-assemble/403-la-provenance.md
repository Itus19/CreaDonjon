# ☑ V4-403 — Un objet vient de quelque part : un peuple, une ville, une époque · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [17-le-butin-assemble](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le niveau d'un objet ne doit pas suivre le personnage mais qui l'a fait. Une fois le ticket fait, le moteur sait dire, pour un lieu et une année, quelles matières, quels niveaux d'artisan, quelle part de magie et quels éléments favoris donnent ses objets.

**À faire.**
- `src/core/butin/provenance.ts` : `provenanceDe(monde, lieu, année, graine)` (spec §7), d'après l'abondance des denrées (V4-84), les institutions et savoirs (V4-39, V4-36, V4-344), la place de la magie (V4-42), les domaines des dieux (V4-384), l'empreinte de la contrée (V4-98), la langue (V4-37).
- Rien n'est gardé : la provenance se recalcule de l'histoire. Aucune lecture de plus par tour (`docs/QUOTAS.md`).
- Lire d'abord `specs/butin-procedural.md` (les sections citées) et l'ADR 0218.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Une ville sans fer donne plus de bronze et d'os qu'une ville qui en produit (test).
- [x] Une capitale avec une école donne des factures plus hautes qu'un hameau, sur mille tirages (test).
- [x] Au réglage de magie « aucune », aucun objet enchanté ne sort (test).
- [x] Une foi du Soleil pose plus souvent la Lumière et le Feu (test).

**Dépend de.** V4-401, V4-402.

**Ce qui a été fait** (31 décembre 2026, sans migration).

- `src/core/butin/provenance.ts` : `faitsDeLaVille(page, solde)` lit la page de la ville (taille, richesse, denrées, savoirs, institutions, place de la magie, fois au grand jour, terre sacrée ou maudite, langue) ; `provenanceDe(faits, année)` en déduit les poids des matières, le niveau ordinaire des artisans et la chance d'un maître, la part d'objets enchantés et le niveau de qui enchante, le penchant pour chaque élément. Aucune requête : la scène a déjà la page.
- Les tirages : `tirerUnArtisan`, `tirerUneMatiere`, `tirerUneFacture` (le vrai jet de métier de V4-401), `tirerUnEnchanteur`, `penchantPour`. V4-404 les enchaîne.
- `data/butin/matieres.json` gagne `frequency`, le poids d'une matière à l'ordinaire du marché.
- **L'époque** : un savoir, une institution ou une terre marquée plus jeune que l'objet n'y est pour rien. La taille, la richesse et les denrées restent celles d'aujourd'hui, car la page ne garde pas celles d'hier.
- La place de la magie est celle de la ville ; aucun réglage de partie ne la plafonne encore, car il n'en existe pas. Là où elle est « absente », rien d'enchanté ne sort. Les plantes et terres altérées de V4-98 vivent avec la nature d'un lieu, hors de la page d'une ville : c'est sa terre sacrée ou maudite qui compte ici.
