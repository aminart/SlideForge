"""Polices intégrées au deck exporté (en Base64) : le rendu est le même sur tous les ordinateurs, sans réseau.
Polices libres (SIL Open Font License, voir fonts/LICENSE-*.txt), jeu de caractères latin (français, anglais)."""
from __future__ import annotations

import base64
import sys
from functools import lru_cache
from pathlib import Path
from typing import Any, Iterable

# famille CSS → fichiers (style, nom du fichier, graisses)
POLICES: dict[str, list[tuple[str, str, str]]] = {
    "Inter": [("normal", "inter-latin-wght-normal.woff2", "100 900")],
    "Roboto Mono": [("normal", "roboto-mono-latin-wght-normal.woff2", "100 700")],
    "Source Serif 4": [
        ("normal", "source-serif-4-latin-wght-normal.woff2", "200 900"),
        ("italic", "source-serif-4-latin-wght-italic.woff2", "200 900"),
    ],
    "Space Grotesk": [("normal", "space-grotesk-latin-wght-normal.woff2", "300 700")],
}

# Paire titres / texte de chaque style de deck (le texte reste en Inter).
POLICE_TITRES_PAR_STYLE = {"editorial": "Source Serif 4", "cyber": "Space Grotesk"}

PLAGE_LATIN = (
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,"
    "U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"
)


def dossier_polices() -> Path:
    if getattr(sys, "frozen", False):
        candidat = Path(getattr(sys, "_MEIPASS")) / "fonts"
        if candidat.is_dir():
            return candidat
    return Path(__file__).resolve().parent / "fonts"


@lru_cache(maxsize=None)
def _data_url(fichier: str) -> str | None:
    chemin = dossier_polices() / fichier
    if not chemin.is_file():
        return None
    return "data:font/woff2;base64," + base64.b64encode(chemin.read_bytes()).decode("ascii")


def familles_utiles(style: str, slides: Iterable[dict[str, Any]], polices_theme: Iterable[str] = ()) -> list[str]:
    """Inter et Roboto Mono partout ; la police de titres du style ; Source Serif 4 dès qu'une citation l'affiche ;
    et celles qu'un thème personnalisé nomme."""
    familles = ["Inter", "Roboto Mono"]
    if style in POLICE_TITRES_PAR_STYLE:
        familles.append(POLICE_TITRES_PAR_STYLE[style])
    if any(s.get("layout") == "quote" for s in slides):
        familles.append("Source Serif 4")
    texte_theme = " ".join(polices_theme).lower()
    familles += [nom for nom in POLICES if nom.lower() in texte_theme]
    return list(dict.fromkeys(familles))


def css_polices(familles: Iterable[str]) -> str:
    regles = []
    for famille in familles:
        for style, fichier, graisses in POLICES.get(famille, []):
            url = _data_url(fichier)
            if not url:
                continue
            regles.append(
                f"@font-face{{font-family:'{famille}';font-style:{style};font-weight:{graisses};font-display:block;"
                f"src:url({url}) format('woff2');unicode-range:{PLAGE_LATIN};}}"
            )
    return "\n".join(regles)
