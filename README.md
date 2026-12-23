# SlideForge

Application de la suite Studio Dock qui transforme un document en présentation orale « anti-PowerPoint » : une idée
par slide, peu de mots à l'écran, et l'essentiel du discours dans les notes de l'orateur.

## Ce que fait l'app

1. **Préparer.** Depuis la page d'accueil « Mes présentations », cliquez sur « Créer une nouvelle présentation ». Déposez un document (PDF, Word, PowerPoint, Excel, page HTML, Markdown ou texte, 25 Mo au plus) ou collez du texte,
   puis choisissez le public (direction, équipe, client) et la durée (5, 15 ou 30 minutes). Dans « Plus
   d'options » : titre, précision sur le public, palette, nombre de slides, rythme sombre / clair et annexes de
   questions-réponses.
2. **Générer.** L'IA réglée dans Studio Dock travaille en trois passes :
   - le **plan narratif** : message central, action attendue de l'audience, un titre-affirmation par slide ;
   - les **slides**, qui suivent ce plan ;
   - une **relecture** par un « directeur artistique », guidée par des contrôles automatiques : chiffres absents du
     document, slides trop chargées, titres trop longs, layouts incomplets.
3. **Studio.** Le 2ᵉ onglet, accessible dès qu'une présentation est ouverte. Chaque slide se modifie directement : texte, mise en page (27 layouts : chiffre clé, contraste,
   trois piliers, recommandations, frise, barres, colonnes, face-à-face, répartition, tableau comparatif, jauge, courbe, tableau de
   bord, courbes comparées, cascade, entonnoir, nuage de points, colonnes empilées, carte de chaleur, schéma sur
   mesure…), thème sombre ou clair, données des graphiques, explication de chaque chiffre
   (elle s'ouvre au clic pendant la présentation),
   schémas Mermaid, images extraites du document, notes. On peut reformuler une slide avec l'IA. Les points à
   vérifier restent affichés jusqu'à « C'est vérifié ».
4. **Présenter ou exporter.** « Présenter » ouvre le deck en plein écran dans l'app. Exporter donne :
   - une **page web** autonome : polices intégrées, utilisable hors ligne, vue présentateur (S), coach de rythme,
     pointeur laser (L), annotation (D), vue d'ensemble (O), écran noir (B), annexes Q&A ;
   - un **PDF 16:9** ;
   - un **mémo oral** imprimable (miniatures, notes et minutage) ;
   - le **projet** (`.slideforge.json`), pour le rouvrir plus tard.

Chaque présentation s'enregistre seule dans **Mes présentations**, la page d'accueil, d'où on la rouvre. Les thèmes personnalisés (couleurs, polices, logo) se
créent dans le panneau Apparence. Présentations et thèmes sont gardés sur le poste, dans le dossier de l'utilisateur
(Windows : `%APPDATA%\SlideForge` ; Mac : `~/Library/Application Support/SlideForge`).

L'IA n'est jamais appelée directement par l'interface : le serveur utilise la connexion et le modèle réglés dans
Studio Dock (Réglages › Modèles d'IA), sans jamais afficher ni journaliser la clé.

## Développer

Prérequis : Python 3.11 ou plus, Node.js 20 ou plus.

```
pip install -r requirements-dev.txt
cd frontend && npm install && cd ..
start_dev.bat
```

`start_dev.bat` lance le serveur (port 8110) et l'interface sur http://localhost:5173. Sur Mac :
`python backend/launcher.py --no-browser` dans un terminal, `cd frontend && npm run dev` dans un autre.

Tests :

```
python -m pytest
cd frontend && npm run build
```

Les tests de `tests/test_contrat.py` vérifient le contrat de Studio Dock : ils doivent toujours passer.

## Organisation du code

| Fichier | Rôle |
|---|---|
| `backend/main.py` | API : extraction du document, storyboard IA en trois passes, reformulation, rendu du deck et du mémo, historique, thèmes. |
| `backend/import_html.py` | Lecture d'une présentation HTML faite ailleurs : texte slide par slide, images intégrées. |
| `backend/qualite.py` | Contrôles sans IA : chiffres introuvables dans le document, densité des slides, structure des layouts. |
| `backend/polices.py`, `backend/fonts/` | Polices libres (OFL) intégrées au deck exporté. |
| `backend/templates/deck.html` | Gabarit du deck : layouts, transitions, ajustement du texte, outils de présentation. |
| `backend/templates/memo.html` | Gabarit du mémo oral. |
| `backend/app_info.py` | Identité de l'app (identifiant `slideforge`, port 8110). |
| `backend/launcher.py` | Point d'entrée de l'exe : contrat de Studio Dock. À ne pas modifier. |
| `frontend/src/App.tsx` | Coquille de l'app : en-tête, navigation entre Mes présentations, Studio et À propos. |
| `frontend/src/atelier/useAtelier.tsx` | État et actions de l'atelier : génération, édition, annuler / rétablir, export, historique. |
| `frontend/src/atelier/EcranPreparer.tsx`, `EcranAtelier.tsx` | Les écrans Préparer et Studio, qui reçoivent l'état de `useAtelier`. |
| `frontend/src/atelier/` (autres) | Éditeurs (schéma, données, SVG, reformulation), thèmes personnalisés, petits composants. |
| `frontend/src/pages/` | Mes présentations (page d'accueil) et À propos. |
| `frontend/src/types.ts`, `outils.ts`, `BarreChargement.tsx` | Types partagés, constantes et utilitaires, barre de génération. |
| `frontend/src/SlideCanvas.tsx` | Slide 16:9 modifiable de l'Atelier. |
| `frontend/src/i18n.ts` | Textes en français et en anglais. |
| `icone/` | Icône de l'app (SVG, `.ico`, `.icns`). |
| `app.spec`, `build_exe.bat`, `build_exe_mac.sh` | Fabrication de l'exe. |

Interface : classes et jetons du design system Night Navy, en-tête `nn-appbar`, titre `nn-page-head`. Seule
l'icône a la couleur propre de l'app.

## Fabriquer l'exe et publier

```
build_exe.bat
```

Les versions suivent `CHANGELOG.md` : chaque PR ajoute sa ligne dans « Non publié » sans toucher à `VERSION`. Une
release est une PR « Version X.Y.Z » qui ne fait que `python scripts/bump_version.py X.Y.Z`. Sa fusion sur `main`
crée le tag, la release et l'exe (workflow `.github/workflows/release.yml`). Ne créez jamais le tag ni la release à
la main.

Dans Studio Dock, l'app s'ajoute dans **Préparer pour l'équipe › Applications** (type « S'ouvre dans le
navigateur », icône `icone/app.svg`), et l'exe se dépose dans son sous-dossier du dossier de l'équipe.

## Le contrat de Studio Dock, en bref

```
SlideForge.exe [--port 8110] [--no-browser] [--version]
GET /health -> {"status": "ok", "app": "slideforge", "name": "SlideForge", "version": "x.y.z"}
```

- `--port` imposé et déjà pris : l'app s'arrête avec le code 2.
- `--no-browser` : Studio Dock ouvre lui-même le navigateur.
- Lancée seule (double-clic), l'app prend le port 8110, ou un port libre, et ouvre le navigateur.

Guide complet des règles de la suite : document « Faire une app de la suite Studio Dock ».
