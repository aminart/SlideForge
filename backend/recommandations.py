"""Slides de recommandations : liste argumentée, recommandation clé et ses raisons, constats et actions.

Chaque élément de `body_items` s'écrit « Titre : détail | Repère » (ou « Constat → Action | Repère ») ; détail et repère
sont facultatifs. Le studio lit le même format dans frontend/src/Recommandations.tsx.
"""
from __future__ import annotations

import re
from typing import Any

# Nombre d'éléments accepté (mini, maxi) par mise en page.
LAYOUTS: dict[str, tuple[int, int]] = {
    "recommendations": (2, 5),
    "key_recommendation": (1, 4),
    "finding_action": (2, 4),
}
# Ces slides portent des arguments : elles ont droit à plus de mots que les autres.
MOTS_MAX = 60


def decouper(texte: str) -> tuple[str, str, str]:
    """(titre, détail, repère) d'un élément. La flèche l'emporte sur les deux-points ; « 10:30 » n'est pas coupé."""
    corps, barre, repere = str(texte or "").rpartition("|")
    if not barre:
        corps, repere = repere, ""
    morceaux = re.split(r"\s*→\s*", corps, maxsplit=1)
    if len(morceaux) == 1:
        morceaux = re.split(r"\s*:(?:\s+|$)", corps, maxsplit=1)
    detail = morceaux[1] if len(morceaux) > 1 else ""
    return morceaux[0].strip(), detail.strip(), repere.strip()


def lignes(slide: dict[str, Any]) -> list[dict[str, str]]:
    bornes = LAYOUTS.get(slide.get("layout") or "")
    if not bornes:
        return []
    elements = [decouper(item) for item in slide.get("body_items") or []]
    remplis = [e for e in elements if e[0] or e[1]]
    return [{"titre": t, "detail": d, "repere": r} for t, d, r in remplis[: bornes[1]]]


def complete(slide: dict[str, Any]) -> bool:
    mini, maxi = LAYOUTS[slide["layout"]]
    elements = [decouper(item) for item in slide.get("body_items") or []]
    if not mini <= len(elements) <= maxi:
        return False
    return slide["layout"] != "finding_action" or all(titre and detail for titre, detail, _ in elements)
