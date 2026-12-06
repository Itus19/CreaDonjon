# ☑ V3.2-92 — Partir d'une carte importée · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Depuis l'écran « Nouvelle partie », importer un export Azgaar complet (JSON) : la carte devient le monde source de cette partie, et de cette partie seulement (décision de l'auteur : chaque partie aura sa carte, rien ne suppose une carte fixe).
- Reprend la lecture de G-7a (fusionnée) et l'import de G-7b (PR #42, à fusionner ou à reprendre) : seules les villes notables ont une page à l'import ; le reste de la carte attend dans le bloc réservé au MJ et se révèle en jouant.
- La conversion se fait dans le navigateur, comme G-7b : le fichier de 7 Mo ne transite pas par une fonction Vercel.

**Critères d'acceptation**
- [x] Avec la carte Anteau (fichiers du projet, `azgaar/`), une partie démarre dans l'une de ses villes. *Vérifié le 29 novembre sur la vraie base : import solo d'Anteau, scène ouverte dans une de ses villes, puis monde supprimé.*
- [x] Une deuxième partie importée depuis une autre carte ne voit rien de la première.
