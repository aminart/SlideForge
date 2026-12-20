# Historique des versions

## [Non publié]

### Ajouté

- Le deck exporté réduit tout seul le texte trop long (titres d'abord, puis texte courant) pour qu'il tienne dans
  la slide, au lieu de le couper.
- Polices intégrées au deck (Inter, Roboto Mono, Source Serif 4, Space Grotesk ; licence OFL) : même rendu sur
  tous les ordinateurs, même hors ligne. Titres en Source Serif 4 pour le style Éditorial, en Space Grotesk pour
  Cyber.

### Modifié

- Rythme sombre / clair par actes (situation, tension, résolution, conclusion) au lieu d'une alternance forcée à
  chaque slide ; une série de plus de 3 slides du même thème est cassée ; annexes Q&A en clair.
- `/api/storyboard` accepte `theme_mode` : `auto` (par actes), ou `dark` / `light` pour un thème dominant, l'autre
  thème étant réservé aux slides fortes (chiffre clé, citation, jauge, conclusion).
- Le style « Charte Entreprise » s'appelle désormais « Sobre » (« Minimal » en anglais).

### Corrigé

- L'exe garde l'historique et les thèmes personnalisés d'une session à l'autre : ils sont enregistrés dans le
  dossier de l'utilisateur (Windows : `%APPDATA%\SlideForge` ; Mac : `~/Library/Application Support/SlideForge`)
  au lieu du dossier temporaire de l'exe, effacé à sa fermeture.

### Modifié

- `studiodock_ia` n'est plus copié dans l'app : il vient du paquet partagé `studiodock-contrat` (Studio Dock).
  Workflow « Mises à jour de la suite » : chaque jour, PR automatique si Night Navy ou ce contrat ont une nouvelle
  version (tests passés, sans changement de version).
### Ajouté

- Workflows GitHub : tests à chaque push, fabrication de l'exe, et release automatique à la fusion d'une PR qui
  change de version (`scripts/bump_version.py`).

## [0.1.0]

- Première version, créée depuis le modèle d'app de la suite Studio Dock.
