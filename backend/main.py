"""Serveur de l'app : l'API sous /api, /health pour Studio Dock, et l'interface compilée pour tout le reste."""
from __future__ import annotations

import base64
from datetime import datetime, timezone
import io
import json
import math
import os
import queue
import re
import sys
import threading
import tempfile
import unicodedata
import uuid
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Any, Callable, Iterator, Literal

import httpx
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import FileResponse, HTMLResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from jinja2 import Environment, FileSystemLoader, select_autoescape
from markitdown import MarkItDown
from PIL import Image
from pydantic import BaseModel, Field, ValidationError, field_validator, model_validator

import graphiques
import import_html
import polices
import qualite
import recommandations
import studiodock_ia
from app_info import APP_ID, APP_NAME, VERSION, dossier_interface

app = FastAPI(title=APP_NAME, version=VERSION)


@app.get("/health")
def sante() -> dict[str, str]:
    """Contrat de Studio Dock : répond dès que le serveur tourne, avec l'identifiant de l'app."""
    return {"status": "ok", "app": APP_ID, "name": APP_NAME, "version": VERSION}


# --- Exemple d'API conservé pour la compatibilité du contrat ---------------------------------------------

class Demande(BaseModel):
    texte: str


@app.post("/api/exemple")
def exemple(demande: Demande) -> dict[str, object]:
    texte = demande.texte.strip()
    if not texte:
        raise HTTPException(status_code=422, detail="Écrivez un texte.")
    mots = texte.split()
    return {"mots": len(mots), "caracteres": len(texte), "majuscules": texte.upper()}


@app.get("/api/ia")
def ia() -> dict[str, object]:
    """Modèle d'IA utilisé par SlideForge, et ceux qu'on peut choisir, sans jamais renvoyer la clé.

    Par défaut, celui que Studio Dock attribue à l'app (Réglages › Modèles d'IA) ; la personne peut en choisir un
    autre parmi toutes les connexions de Studio Dock (voir PUT /api/ia/modele).
    """
    return _etat_ia()


class ChoixModele(BaseModel):
    """Modèle choisi dans SlideForge. Les deux à null : revenir au modèle attribué par Studio Dock."""

    connexion: str | None = Field(default=None, max_length=200)
    modele: str | None = Field(default=None, max_length=300)


@app.put("/api/ia/modele")
def choisir_modele(choix: ChoixModele) -> dict[str, object]:
    if not choix.connexion and not choix.modele:
        _enregistrer_modele_choisi(None)
        return _etat_ia()
    if _resoudre_modele(choix.connexion or "", choix.modele or "") is None:
        raise HTTPException(status_code=422, detail="Ce modèle d'IA n'existe plus dans Studio Dock.")
    _enregistrer_modele_choisi({"connexion": choix.connexion, "modele": choix.modele})
    return _etat_ia()


def _fichier_reglages() -> Path:
    return _dossier_donnees() / "reglages.json"


def _modele_choisi() -> dict[str, str] | None:
    """Modèle choisi dans SlideForge (reglages.json), ou None : celui de Studio Dock."""
    try:
        donnees = json.loads(_fichier_reglages().read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    choix = donnees.get("modele_ia") if isinstance(donnees, dict) else None
    if isinstance(choix, dict) and isinstance(choix.get("connexion"), str) and isinstance(choix.get("modele"), str):
        return {"connexion": choix["connexion"], "modele": choix["modele"]}
    return None


def _enregistrer_modele_choisi(choix: dict[str, str] | None) -> None:
    fichier = _fichier_reglages()
    try:
        donnees = json.loads(fichier.read_text(encoding="utf-8"))
        if not isinstance(donnees, dict):
            donnees = {}
    except (OSError, ValueError):
        donnees = {}
    if choix is None:
        donnees.pop("modele_ia", None)
    else:
        donnees["modele_ia"] = choix
    try:
        fichier.parent.mkdir(parents=True, exist_ok=True)
        fichier.write_text(json.dumps(donnees, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError as exc:
        raise HTTPException(status_code=500, detail="Impossible d'enregistrer le choix du modèle d'IA.") from exc


def _resoudre_modele(connexion_id: str, modele: str) -> studiodock_ia.Choix | None:
    for connexion in studiodock_ia.connexions():
        if connexion.id == connexion_id and modele in connexion.models:
            return studiodock_ia.Choix(connexion=connexion, model=modele)
    return None


def _choix_ia() -> studiodock_ia.Choix | None:
    """Modèle choisi dans SlideForge s'il existe encore dans Studio Dock, sinon celui que Studio Dock attribue."""
    choisi = _modele_choisi()
    if choisi is not None:
        trouve = _resoudre_modele(choisi["connexion"], choisi["modele"])
        if trouve is not None:
            return trouve
    return studiodock_ia.pour_app(APP_ID)


def _etat_ia() -> dict[str, object]:
    disponibles = [
        {"connexion_id": c.id, "connexion": c.name, "modele": m, "local": c.local}
        for c in studiodock_ia.connexions()
        for m in c.models
    ]
    choisi = _modele_choisi()
    choix_app = _resoudre_modele(choisi["connexion"], choisi["modele"]) if choisi else None
    defaut = studiodock_ia.pour_app(APP_ID)
    choix = choix_app or defaut
    if choix is None:
        return {"configure": False, "modeles": disponibles} if disponibles else {"configure": False}
    return {
        "configure": True,
        "connexion": choix.connexion.name,
        "connexion_id": choix.connexion.id,
        "modele": choix.model,
        "local": choix.connexion.local,
        # « app » : choisi dans SlideForge ; « studiodock » : attribué par Studio Dock.
        "source": "app" if choix_app is not None else "studiodock",
        "defaut": {"connexion": defaut.connexion.name, "modele": defaut.model} if defaut else None,
        "modeles": disponibles,
    }


# --- SlideForge : schémas, extraction, storyboard IA et rendu HTML ---------------------------------------

EXTENSIONS_AUTORISEES = {".pdf", ".docx", ".pptx", ".xlsx", ".md", ".markdown", ".txt", ".html", ".htm"}
EXTENSIONS_HTML = {".html", ".htm"}
EXTENSIONS_TEXTE = {".md", ".markdown", ".txt"}  # déjà du texte : lu tel quel, sans MarkItDown
TAILLE_MAX_FICHIER = 25 * 1024 * 1024  # 25 Mo

SlideLayout = Literal[
    "hero_title",
    "big_stat",
    "contrast",
    "three_pillars",
    "split_visual",
    "full_bleed_image",
    "timeline",
    "quote",
    "takeaway",
    "scale_bars",
    "donut_metric",
    "sparkline_trend",
    "custom_visual",
    "column_chart",
    "versus",
    "stacked_share",
    "comparison_table",
    "kpi_grid",
    "dual_line",
    "waterfall",
    "funnel",
    "scatter_plot",
    "stacked_columns",
    "heatmap",
    "recommendations",
    "key_recommendation",
    "finding_action",
]
SlideTheme = Literal["dark", "light"]
DeckStyle = Literal["midnight", "editorial", "emerald", "cyber", "monochrome", "corporate"]
DeckTransition = Literal["cinematic", "morph", "slide", "zoom", "fade"]
AudiencePreset = Literal["direction", "equipe", "client"]
CardStyle = Literal["flat", "border", "shadow", "brutalist"]
BgPattern = Literal["none", "grid", "dots", "gradient"]

DEFAULT_FONT_HEADING = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'
DEFAULT_FONT_BODY = '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif'
TAILLE_MAX_VISUEL_DATA_URL = 12 * 1024 * 1024  # visuel ajouté sur une slide, en Data URL Base64
VISUELS_MAX = 6  # par slide
TAILLE_MAX_LOGO_DATA_URL = 3 * 1024 * 1024  # 3 Mo en Data URL Base64

AUDIENCE_DIRECTIVES: dict[AudiencePreset, str] = {
    "direction": (
        "Audience DIRECTION : approche ultra-synthétique orientée décisions, impact business, ROI, risques majeurs "
        "et arbitrages attendus. Va droit au but dès les premières slides."
    ),
    "equipe": (
        "Audience ÉQUIPE PROJET : focus sur l'organisation, le process, les jalons concrets, les livrables, "
        "les responsabilités et les points de coordination opérationnelle."
    ),
    "client": (
        "Audience CLIENT : focus sur les bénéfices concrets, la valeur créée, les preuves chiffrées, "
        "la réassurance, la simplicité d'adoption et les prochaines étapes claires."
    ),
}

DUREE_MAX_MINUTES = 180
# Repères (minutes, slides principales) : 15 / 30 / 45 min / 1 h proposées à l'écran, toute autre durée interpolée.
_REPERES_DUREE: tuple[tuple[int, int], ...] = ((1, 3), (5, 6), (15, 11), (30, 18), (45, 22), (60, 25))
SLIDES_MAX = 25


def slides_pour_duree(minutes: int) -> int:
    """Nombre de slides principales visé pour un temps de parole (au-delà d'1 h : plafonné à SLIDES_MAX)."""
    if minutes >= _REPERES_DUREE[-1][0]:
        return SLIDES_MAX
    for (m0, s0), (m1, s1) in zip(_REPERES_DUREE, _REPERES_DUREE[1:]):
        if m0 <= minutes <= m1:
            return round(s0 + (s1 - s0) * (minutes - m0) / (m1 - m0))
    return _REPERES_DUREE[0][1]


def directive_duree(minutes: int, nb_slides: int | None = None) -> str:
    """Consigne de rythme envoyée à l'IA pour un temps de parole de `minutes`."""
    slides = nb_slides or slides_pour_duree(minutes)
    secondes = round(minutes * 60 / max(1, slides))
    if minutes <= 8:
        style = "coupe drastique, uniquement l'essentiel décisif, notes présentateur très rythmées (2 phrases incisives)"
    elif minutes <= 20:
        style = (
            "équilibre entre synthèse, preuves chiffrées et illustrations, notes présentateur fluides "
            "(3 à 4 phrases avec transitions)"
        )
    elif minutes <= 40:
        style = (
            "arc narratif complet avec contexte, preuves, exemples concrets et feuille de route détaillée ; "
            "notes présentateur riches (4 à 6 phrases)"
        )
    else:
        style = (
            "format conférence : arc narratif complet découpé en chapitres clairement annoncés, plusieurs exemples "
            "concrets par partie, moments de respiration (chiffre clé, citation) ; notes présentateur très riches "
            "(6 à 8 phrases, avec exemples et transitions à dire à l'oral)"
        )
    return f"Temps de parole : {minutes} MIN (environ {slides} slides, ~{secondes} secondes par slide) : {style}."


LAYOUTS_ORDRE: tuple[SlideLayout, ...] = (
    "hero_title",
    "big_stat",
    "contrast",
    "three_pillars",
    "split_visual",
    "full_bleed_image",
    "timeline",
    "quote",
    "takeaway",
    "scale_bars",
    "donut_metric",
    "sparkline_trend",
    "custom_visual",
    "column_chart",
    "versus",
    "stacked_share",
    "comparison_table",
    "kpi_grid",
    "dual_line",
    "waterfall",
    "funnel",
    "scatter_plot",
    "stacked_columns",
    "heatmap",
    "recommendations",
    "key_recommendation",
    "finding_action",
)
LAYOUTS_VALIDES = set(LAYOUTS_ORDRE)
ACTES = ("situation", "tension", "resolution", "conclusion")
ThemeMode = Literal["auto", "dark", "light"]
# Slides fortes : avec un thème dominant, ce sont elles qui prennent l'autre thème, comme une ponctuation.
LAYOUTS_FORTS = frozenset({"big_stat", "quote", "donut_metric"})
# Au-delà de 3 slides du même thème à la suite, la suivante bascule pour relancer l'attention.
SERIE_THEME_MAX = 3


SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG_NS)
ET.register_namespace("xlink", XLINK_NS)

# Liste blanche : tout ce qui n'y figure pas est retiré (balises, attributs), au lieu de chercher le mal par regex.
SVG_BALISES_AUTORISEES = {
    "svg", "g", "defs", "title", "desc", "symbol", "use", "path", "rect", "circle", "ellipse", "line",
    "polyline", "polygon", "text", "tspan", "textPath", "linearGradient", "radialGradient", "stop", "clipPath",
    "mask", "marker", "pattern", "filter", "feGaussianBlur", "feOffset", "feMerge", "feMergeNode", "feBlend",
    "feColorMatrix", "feFlood", "feComposite", "feDropShadow",
}
SVG_ATTRIBUTS_AUTORISES = {
    "id", "class", "style", "viewBox", "preserveAspectRatio", "width", "height", "x", "y", "x1", "y1", "x2", "y2",
    "cx", "cy", "r", "rx", "ry", "fx", "fy", "d", "points", "pathLength", "transform", "fill", "fill-opacity",
    "fill-rule", "clip-rule", "stroke", "stroke-width", "stroke-opacity", "stroke-linecap", "stroke-linejoin",
    "stroke-dasharray", "stroke-dashoffset", "stroke-miterlimit", "opacity", "color", "clip-path", "mask",
    "filter", "marker-start", "marker-mid", "marker-end", "font-family", "font-size", "font-weight",
    "font-style", "letter-spacing", "text-anchor", "dominant-baseline", "alignment-baseline", "dx", "dy",
    "rotate", "textLength", "lengthAdjust", "startOffset", "offset", "stop-color", "stop-opacity",
    "gradientUnits", "gradientTransform", "spreadMethod", "patternUnits", "patternContentUnits",
    "patternTransform", "clipPathUnits", "maskUnits", "maskContentUnits", "markerWidth", "markerHeight",
    "markerUnits", "refX", "refY", "orient", "visibility", "display", "vector-effect", "shape-rendering",
    "stdDeviation", "in", "in2", "result", "mode", "type", "values", "operator", "k1", "k2", "k3", "k4",
    "flood-color", "flood-opacity", "filterUnits", "primitiveUnits", "href",
}
_SVG_URL = re.compile(r"url\(\s*(['\"]?)(.*?)\1\s*\)", re.IGNORECASE | re.DOTALL)
_SVG_VALEUR_INTERDITE = re.compile(r"javascript:|vbscript:|data:|expression\s*\(|@import|behavior\s*:", re.IGNORECASE)
_ENTITES_HTML = {"&nbsp;": "&#160;", "&ndash;": "&#8211;", "&mdash;": "&#8212;", "&hellip;": "&#8230;",
                 "&laquo;": "&#171;", "&raquo;": "&#187;", "&euro;": "&#8364;", "&times;": "&#215;", "&rarr;": "&#8594;"}


def _valeur_svg_sure(valeur: str) -> bool:
    """Refuse toute valeur qui pourrait exécuter du code ou charger une ressource (sauf url(#id) interne)."""
    compacte = re.sub(r"[\s\x00-\x1f]+", "", valeur)
    if _SVG_VALEUR_INTERDITE.search(compacte):
        return False
    return all(cible.strip().startswith("#") for _, cible in _SVG_URL.findall(valeur))


def _assainir_element_svg(element: ET.Element) -> None:
    for enfant in list(element):
        nom = enfant.tag.split("}", 1)[-1] if isinstance(enfant.tag, str) else ""
        espace = enfant.tag[1:].split("}", 1)[0] if isinstance(enfant.tag, str) and enfant.tag.startswith("{") else SVG_NS
        if espace != SVG_NS or nom not in SVG_BALISES_AUTORISEES:
            element.remove(enfant)
            continue
        _assainir_element_svg(enfant)
    for cle in list(element.attrib):
        valeur = element.attrib[cle]
        espace, nom = (cle[1:].split("}", 1) if cle.startswith("{") else ("", cle))
        autorise = (espace == "" and nom in SVG_ATTRIBUTS_AUTORISES) or (espace == XLINK_NS and nom == "href")
        if nom == "href":
            # Lien interne uniquement (<use href="#forme">), jamais d'URL ni de lien cliquable.
            autorise = autorise and valeur.strip().startswith("#")
        if not autorise or not _valeur_svg_sure(valeur):
            del element.attrib[cle]


def _nettoyer_svg(brut: str, assurer_viewbox: bool = False) -> str | None:
    """Assainit un SVG autonome par liste blanche (balises et attributs connus, aucun script ni ressource externe).

    Le SVG est analysé comme du XML : les entités (ex. « javascript&#58; ») sont décodées avant la vérification,
    ce qui ferme les contournements possibles avec un simple filtrage par expressions régulières.
    """
    texte = brut.strip()
    if texte.startswith("```"):
        texte = re.sub(r"^```(?:svg|xml|html)?\s*", "", texte, flags=re.IGNORECASE)
        texte = re.sub(r"\s*```$", "", texte)
    minuscule = texte.lower()
    if "<svg" not in minuscule or "</svg>" not in minuscule:
        return None
    svg = texte[minuscule.find("<svg") : minuscule.rfind("</svg>") + len("</svg>")]
    if "<!doctype" in svg.lower() or "<!entity" in svg.lower():
        return None
    for entite, numerique in _ENTITES_HTML.items():
        svg = svg.replace(entite, numerique)
    # Les modèles d'IA oublient souvent l'espace de noms : on l'ajoute pour que l'analyse XML aboutisse.
    if not re.match(r"<svg\b[^>]*\sxmlns\s*=", svg, flags=re.IGNORECASE):
        svg = re.sub(r"<svg\b", f'<svg xmlns="{SVG_NS}"', svg, count=1, flags=re.IGNORECASE)
    if "xlink:" in svg and "xmlns:xlink" not in svg:
        svg = re.sub(r"<svg\b", f'<svg xmlns:xlink="{XLINK_NS}"', svg, count=1, flags=re.IGNORECASE)
    try:
        racine = ET.fromstring(svg)
    except ET.ParseError:
        return None
    if racine.tag != f"{{{SVG_NS}}}svg":
        return None
    _assainir_element_svg(racine)
    if assurer_viewbox and "viewBox" not in racine.attrib:
        racine.set("viewBox", "0 0 800 450")
    return ET.tostring(racine, encoding="unicode", short_empty_elements=True).strip() or None


def _estimer_secondes_slide(notes: str, headline: str = "") -> int:
    mots = len((notes or "").split())
    if mots == 0:
        mots_titre = len((headline or "").split())
        return max(15, min(35, mots_titre * 3))
    # Débit oral confortable : ~135 mots / minute
    return max(15, int(round((mots / 135.0) * 60.0)))


def _formater_duree_fr(secondes: int) -> str:
    sec = max(0, int(secondes))
    m, s = divmod(sec, 60)
    if m == 0:
        return f"{s} s"
    if s == 0:
        return f"{m} min"
    return f"{m} min {s:02d}"


def _parser_nombre_souple(val: Any, defaut: float = 0.0) -> float:
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return float(val)
    if isinstance(val, str):
        m = re.search(r"[-+]?\d+(?:[.,]\d+)?", re.sub(r"[\u00a0\u202f ]", "", val).replace("\u2212", "-"))
        if m:
            try:
                return float(m.group(0).replace(",", "."))
            except ValueError:
                pass
    return defaut


EXPLICATION_MAX = 600


def _texte_explication(v: Any) -> str:
    """Explication d'un chiffre, saisie par l'orateur : les retours à la ligne sont gardés."""
    return str(v or "").replace("\r\n", "\n").strip()[:EXPLICATION_MAX]


class ChartDataItem(BaseModel):
    label: str
    value: float
    display_value: str = ""
    highlight: bool = False
    # Seconde série (column_chart, dual_line, kpi_grid) : la même catégorie mesurée une autre année, pour un autre
    # groupe… Pour scatter_plot, la position verticale du point.
    compare_value: float | None = None
    compare_display_value: str = ""
    # Pourquoi ce chiffre : saisi dans le studio, ouvert au clic pendant la présentation.
    explanation: str = ""

    @field_validator("explanation", mode="before")
    @classmethod
    def _normaliser_explication(cls, v: Any) -> str:
        return _texte_explication(v)

    @model_validator(mode="before")
    @classmethod
    def _texte_de_la_valeur_comparee(cls, v: Any) -> Any:
        # « 90 k€ » donné comme valeur : le texte sert d'affichage, comme pour display_value.
        if isinstance(v, dict) and isinstance(v.get("compare_value"), str) and not v.get("compare_display_value"):
            return {**v, "compare_display_value": v["compare_value"].strip()}
        return v

    @field_validator("compare_value", mode="before")
    @classmethod
    def _valeur_comparee(cls, v: Any) -> float | None:
        if v is None or (isinstance(v, str) and not v.strip()):
            return None
        valeur = _parser_nombre_souple(v, float("nan"))
        return None if math.isnan(valeur) else valeur

    @field_validator("label", "display_value", "compare_display_value", mode="before")
    @classmethod
    def _texte_champ(cls, v: Any) -> str:
        if v is None:
            return ""
        return str(v).strip()

    @field_validator("value", mode="before")
    @classmethod
    def _valeur_flottante(cls, v: Any) -> float:
        return _parser_nombre_souple(v, 0.0)

    @field_validator("highlight", mode="before")
    @classmethod
    def _bool_souple(cls, v: Any) -> bool:
        if isinstance(v, bool):
            return v
        if isinstance(v, str):
            return v.strip().lower() in {"true", "1", "yes", "oui"}
        return bool(v)

    def model_post_init(self, __context: Any) -> None:
        if not self.display_value:
            self.display_value = _texte_nombre(self.value)
        if self.compare_value is None:
            self.compare_display_value = ""
        elif not self.compare_display_value:
            self.compare_display_value = _texte_nombre(self.compare_value)


def _texte_nombre(valeur: float) -> str:
    return f"{int(valeur)}" if float(valeur).is_integer() else f"{valeur:g}"


TABLE_COLONNES_MAX = 7  # une carte de chaleur a jusqu'à 6 colonnes de valeurs
TABLE_LIGNES_MAX = 6


class TableData(BaseModel):
    """Tableau comparatif : `columns[0]` nomme les critères, les colonnes suivantes sont les options comparées.

    Sert aussi aux colonnes empilées et à la carte de chaleur : une ligne par colonne empilée ou par rangée."""

    columns: list[str] = Field(default_factory=list)
    rows: list[list[str]] = Field(default_factory=list)
    highlight_column: int | None = None
    # Explication de chaque cellule, à la même place que dans `rows` ; vide si aucune cellule n'est expliquée.
    explanations: list[list[str]] = Field(default_factory=list)

    @field_validator("explanations", mode="before")
    @classmethod
    def _normaliser_explications(cls, v: Any) -> list[list[str]]:
        if not isinstance(v, list):
            return []
        return [[_texte_explication(c) for c in ligne] if isinstance(ligne, list) else [] for ligne in v]

    @field_validator("columns", mode="before")
    @classmethod
    def _normaliser_colonnes(cls, v: Any) -> list[str]:
        if not isinstance(v, list):
            return []
        return [str(c if c is not None else "").strip()[:60] for c in v][:TABLE_COLONNES_MAX]

    @field_validator("rows", mode="before")
    @classmethod
    def _normaliser_lignes(cls, v: Any) -> list[list[str]]:
        if not isinstance(v, list):
            return []
        lignes: list[list[str]] = []
        for ligne in v:
            if isinstance(ligne, dict):
                cellules = [ligne.get("label") or ligne.get("criterion") or "", *(ligne.get("cells") or ligne.get("values") or [])]
            elif isinstance(ligne, list):
                cellules = ligne
            else:
                continue
            lignes.append([str(c if c is not None else "").strip()[:80] for c in cellules][:TABLE_COLONNES_MAX])
        return lignes[:TABLE_LIGNES_MAX]

    @field_validator("highlight_column", mode="before")
    @classmethod
    def _normaliser_colonne_forte(cls, v: Any) -> int | None:
        if isinstance(v, bool) or v is None:
            return None
        try:
            index = int(v)
        except (TypeError, ValueError):
            return None
        return index if index >= 1 else None

    def model_post_init(self, __context: Any) -> None:
        largeur = len(self.columns)
        gardees = [i for i, ligne in enumerate(self.rows) if any(ligne)] if largeur else []
        explications = [
            ((self.explanations[i] if i < len(self.explanations) else []) + [""] * largeur)[:largeur] for i in gardees
        ]
        self.explanations = explications if any(any(ligne) for ligne in explications) else []
        self.rows = [(self.rows[i] + [""] * largeur)[:largeur] for i in gardees]
        if self.highlight_column is not None and self.highlight_column >= largeur:
            self.highlight_column = None


def _nombre_borne(v: Any, defaut: float, mini: float, maxi: float) -> float:
    try:
        valeur = float(v)
    except (TypeError, ValueError):
        return defaut
    return max(mini, min(maxi, valeur)) if math.isfinite(valeur) else defaut


class Visuel(BaseModel):
    """Visuel ajouté par l'orateur sur une slide, quelle que soit sa mise en page : une image ou un schéma Mermaid.

    À droite ou à gauche, le texte se resserre pour lui laisser la place ; « free », il est posé librement.
    Position et largeur sont en % de la slide ; la hauteur suit les proportions du visuel.
    """

    id: str = ""
    kind: Literal["image", "diagram"] = "image"
    src: str = ""
    code: str = ""
    alt: str = ""
    place: Literal["right", "left", "free"] = "right"
    x: float = 0.0
    y: float = 0.0
    w: float = 34.0

    @field_validator("id", "alt", mode="before")
    @classmethod
    def _texte_court(cls, v: Any) -> str:
        return " ".join(str(v or "").split())[:200]

    @field_validator("src", mode="before")
    @classmethod
    def _valider_src(cls, v: Any) -> str:
        texte = str(v or "").strip()
        return texte if texte.startswith("data:image/") and len(texte) <= TAILLE_MAX_VISUEL_DATA_URL else ""

    @field_validator("code", mode="before")
    @classmethod
    def _valider_code(cls, v: Any) -> str:
        return str(v or "").strip()[:8000]

    @field_validator("x", "y", mode="before")
    @classmethod
    def _borner_position(cls, v: Any) -> float:
        return _nombre_borne(v, 0.0, 0.0, 95.0)

    @field_validator("w", mode="before")
    @classmethod
    def _borner_largeur(cls, v: Any) -> float:
        return _nombre_borne(v, 34.0, 5.0, 100.0)


class Slide(BaseModel):
    layout: SlideLayout
    theme: SlideTheme = "dark"
    kicker: str = ""
    headline: str
    body_items: list[str] = Field(default_factory=list)
    stat: str | None = None
    # Pourquoi ce chiffre, pour le chiffre clé et la jauge (voir ChartDataItem.explanation).
    stat_explanation: str = ""
    image_query: str | None = None
    image_data: str | None = None
    diagram_code: str | None = None
    svg_graphic: str | None = None
    custom_svg: str | None = None
    image_prompt: str | None = None
    chart_data: list[ChartDataItem] = Field(default_factory=list)
    # Noms des deux séries (ex. « 2025 », « 2024 ») quand `compare_value` est renseigné ; des deux axes pour scatter_plot.
    series_labels: list[str] = Field(default_factory=list)
    table_data: TableData | None = None
    target_percent: float | None = Field(default=None, ge=0.0, le=100.0)
    visuals: list[Visuel] = Field(default_factory=list)
    is_appendix: bool = False
    speaker_notes: str = ""
    # Acte de l'histoire (situation, tension, resolution, conclusion) : il règle le rythme sombre / clair.
    act: str = ""

    @field_validator("act", mode="before")
    @classmethod
    def _valider_acte(cls, v: Any) -> str:
        texte = str(v or "").strip().lower()
        return texte if texte in ACTES else ""
    # Alertes de la relecture (chiffre introuvable dans le document, slide chargée…), affichées dans l'atelier.
    alerts: list[str] = Field(default_factory=list)
    # Passage du document qui justifie la slide, recopié mot pour mot : il sert à vérifier qu'elle n'invente rien.
    source_excerpt: str = ""

    @field_validator("stat_explanation", mode="before")
    @classmethod
    def _normaliser_explication_stat(cls, v: Any) -> str:
        return _texte_explication(v)

    @field_validator("source_excerpt", mode="before")
    @classmethod
    def _normaliser_extrait(cls, v: Any) -> str:
        texte = re.sub(r"\s+", " ", str(v or "")).strip()
        return texte[:600]

    @field_validator("alerts", mode="before")
    @classmethod
    def _normaliser_alertes(cls, v: Any) -> list[str]:
        if not isinstance(v, list):
            return []
        return [str(a).strip() for a in v if isinstance(a, str) and a.strip()][:12]

    @field_validator("layout", mode="before")
    @classmethod
    def _valider_layout(cls, v: Any) -> str:
        if isinstance(v, str):
            val = v.strip().lower()
            if val in LAYOUTS_VALIDES:
                return val
        return "split_visual"

    @field_validator("theme", mode="before")
    @classmethod
    def _valider_theme(cls, v: Any) -> str:
        if isinstance(v, str) and v.strip().lower() in {"dark", "light"}:
            return v.strip().lower()
        return "dark"

    @field_validator("kicker", "headline", "speaker_notes", mode="before")
    @classmethod
    def _texte_propre(cls, v: Any) -> str:
        if v is None:
            return ""
        return str(v).strip()

    @field_validator("body_items", mode="before")
    @classmethod
    def _normaliser_body_items(cls, v: Any) -> list[str]:
        if v is None:
            return []
        if isinstance(v, str):
            lignes = [ligne.strip(" -•\t") for ligne in v.splitlines() if ligne.strip()]
            return lignes
        if isinstance(v, list):
            resultat: list[str] = []
            for item in v:
                if item is None:
                    continue
                if isinstance(item, dict):
                    titre = str(item.get("title") or item.get("label") or "").strip()
                    texte = str(item.get("text") or item.get("description") or item.get("value") or "").strip()
                    if titre and texte:
                        resultat.append(f"{titre} : {texte}")
                    elif titre or texte:
                        resultat.append(titre or texte)
                else:
                    texte = str(item).strip()
                    if texte:
                        resultat.append(texte)
            return resultat
        return []

    @field_validator("stat", mode="before")
    @classmethod
    def _normaliser_stat(cls, v: Any) -> str | None:
        if v is None or v == "":
            return None
        if isinstance(v, dict):
            valeur = str(v.get("value") or v.get("number") or v.get("stat") or "").strip()
            unite = str(v.get("unit") or "").strip()
            compose = f"{valeur}{unite}".strip()
            return compose or None
        texte = str(v).strip()
        return texte or None

    @field_validator("image_query", mode="before")
    @classmethod
    def _normaliser_image_query(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        return texte or None

    @field_validator("image_data", mode="before")
    @classmethod
    def _valider_image_data(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        if not texte:
            return None
        if not texte.startswith("data:image/"):
            raise ValueError("image_data doit être une image encodée en Data URL Base64 (data:image/...).")
        return texte

    @field_validator("diagram_code", mode="before")
    @classmethod
    def _normaliser_diagram_code(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        if texte.startswith("```"):
            texte = re.sub(r"^```(?:mermaid)?\s*", "", texte, flags=re.IGNORECASE)
            texte = re.sub(r"\s*```$", "", texte)
        return texte.strip() or None

    @field_validator("svg_graphic", mode="before")
    @classmethod
    def _normaliser_svg_graphic(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        if not texte:
            return None
        return _nettoyer_svg(texte)

    @field_validator("custom_svg", mode="before")
    @classmethod
    def _normaliser_custom_svg(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        if not texte:
            return None
        return _nettoyer_svg(texte, assurer_viewbox=True)

    @field_validator("image_prompt", mode="before")
    @classmethod
    def _normaliser_image_prompt(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        return texte or None

    @field_validator("is_appendix", mode="before")
    @classmethod
    def _normaliser_appendix(cls, v: Any) -> bool:
        if isinstance(v, bool):
            return v
        if isinstance(v, str):
            return v.strip().lower() in {"true", "1", "yes", "oui"}
        return bool(v)

    @field_validator("chart_data", mode="before")
    @classmethod
    def _normaliser_chart_data(cls, v: Any) -> list[Any]:
        if v is None:
            return []
        if isinstance(v, list):
            propre: list[Any] = []
            for item in v:
                if isinstance(item, (dict, ChartDataItem)):
                    propre.append(item)
            return propre
        return []

    @field_validator("series_labels", mode="before")
    @classmethod
    def _normaliser_series(cls, v: Any) -> list[str]:
        if not isinstance(v, list):
            return []
        return [str(n if n is not None else "").strip()[:40] for n in v][:2]

    @field_validator("table_data", mode="before")
    @classmethod
    def _normaliser_table(cls, v: Any) -> Any:
        if isinstance(v, (dict, TableData)):
            return v
        return None

    @field_validator("visuals", mode="before")
    @classmethod
    def _normaliser_visuels(cls, v: Any) -> list[Visuel]:
        """Un visuel illisible est écarté sans faire perdre la slide."""
        gardes: list[Visuel] = []
        for item in v if isinstance(v, list) else []:
            try:
                visuel = Visuel.model_validate(item)
            except ValidationError:
                continue
            if visuel.src if visuel.kind == "image" else visuel.code:
                gardes.append(visuel)
        return gardes[:VISUELS_MAX]

    @field_validator("target_percent", mode="before")
    @classmethod
    def _normaliser_target_percent(cls, v: Any) -> float | None:
        if v is None or v == "":
            return None
        val = _parser_nombre_souple(v, -1.0)
        if val < 0:
            return None
        return max(0.0, min(100.0, val))


class Storyboard(BaseModel):
    title: str = "Présentation SlideForge"
    subtitle: str = ""
    # Le fil rouge du plan narratif : l'idée unique à retenir, et ce que l'audience doit faire en sortant.
    key_message: str = ""
    audience_action: str = ""
    # Ce que la relecture automatique a corrigé, slide par slide.
    review: list[str] = Field(default_factory=list)
    slides: list[Slide] = Field(min_length=1)

    @field_validator("title", "subtitle", "key_message", "audience_action", mode="before")
    @classmethod
    def _str_propre(cls, v: Any) -> str:
        if v is None:
            return ""
        return str(v).strip()

    @field_validator("review", mode="before")
    @classmethod
    def _normaliser_revue(cls, v: Any) -> list[str]:
        if not isinstance(v, list):
            return []
        return [str(a).strip() for a in v if isinstance(a, str) and a.strip()][:40]


class StoryboardRequest(BaseModel):
    markdown: str
    title: str | None = None
    audience: str | None = None
    audience_preset: AudiencePreset | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=DUREE_MAX_MINUTES)
    slide_count: int | None = Field(default=None, ge=3, le=SLIDES_MAX)
    # Consigne libre de l'auteur pour la construction des slides (ton, structure, points à mettre en avant…).
    extra_instructions: str = Field(default="", max_length=2000)
    include_appendix: bool = True
    language: str = Field(default="fr")
    # « auto » : le thème change à chaque acte. « dark » / « light » : un thème dominant, l'autre réservé aux slides
    # fortes (chiffre clé, citation, conclusion).
    theme_mode: ThemeMode = "auto"


class SlideRewriteRequest(BaseModel):
    slide: Slide
    instruction: str
    deck_title: str = ""
    audience: str | None = None
    audience_preset: AudiencePreset | None = None
    duration_minutes: int | None = Field(default=None, ge=1, le=DUREE_MAX_MINUTES)
    language: str = Field(default="fr")
    # Document d'origine : s'il est fourni, la slide reformulée repasse les contrôles (chiffres, densité).
    source_markdown: str = ""


def _valider_petite_image(v: Any) -> str | None:
    """Logo d'un thème ou image du pied de page : une Data URL, jamais une adresse distante."""
    texte = "" if v is None else str(v).strip()
    if not texte:
        return None
    if not texte.startswith("data:image/"):
        raise ValueError("L'image doit être encodée en Data URL (data:image/...).")
    if len(texte) > TAILLE_MAX_LOGO_DATA_URL:
        raise ValueError("L'image dépasse la taille maximale autorisée (3 Mo).")
    return texte


class CustomTheme(BaseModel):
    id: str = ""
    name: str = Field(min_length=1, max_length=80)
    bg_light: str = "#F7F8FC"
    bg_dark: str = "#0B1020"
    text_light: str = "#11162B"
    text_dark: str = "#F5F7FF"
    muted: str = "#64748B"
    accent: str = "#4B5BEF"
    accent_2: str = "#38BDF8"
    font_heading: str = DEFAULT_FONT_HEADING
    font_body: str = DEFAULT_FONT_BODY
    card_radius: int = Field(default=16, ge=0, le=24)
    card_style: CardStyle = "border"
    bg_pattern: BgPattern = "none"
    logo_data_url: str | None = None

    @field_validator("id", mode="before")
    @classmethod
    def _normaliser_id(cls, v: Any) -> str:
        if v is None:
            return ""
        brut = unicodedata.normalize("NFKD", str(v).strip()).encode("ascii", "ignore").decode("ascii")
        return re.sub(r"[^a-z0-9-]+", "-", brut.lower()).strip("-")[:60]

    @field_validator("name", mode="before")
    @classmethod
    def _normaliser_name(cls, v: Any) -> str:
        texte = "" if v is None else str(v).strip()
        if not texte:
            raise ValueError("Le nom du thème est requis.")
        return texte[:80]

    @field_validator("bg_light", "bg_dark", "text_light", "text_dark", "muted", "accent", "accent_2", mode="before")
    @classmethod
    def _valider_hex(cls, v: Any) -> str:
        texte = "" if v is None else str(v).strip()
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", texte):
            raise ValueError(f"Couleur hexadécimale invalide (#RRGGBB attendu) : {texte!r}")
        return texte.upper()

    @field_validator("font_heading", "font_body", mode="before")
    @classmethod
    def _nettoyer_police(cls, v: Any) -> str:
        texte = "" if v is None else str(v).strip()
        texte = re.sub(r"[;{}<>\r\n]+", "", texte).strip()
        return texte[:180] if texte else DEFAULT_FONT_BODY

    @field_validator("logo_data_url", mode="before")
    @classmethod
    def _valider_logo(cls, v: Any) -> str | None:
        return _valider_petite_image(v)


class PiedDePage(BaseModel):
    """Pied de page de la présentation, sur toutes les slides. Sans image, le logo du thème est utilisé."""

    footer_text: str = ""
    footer_image: str | None = None

    @field_validator("footer_text", mode="before")
    @classmethod
    def _nettoyer_texte_pied(cls, v: Any) -> str:
        return "" if v is None else " ".join(str(v).split())[:120]

    @field_validator("footer_image", mode="before")
    @classmethod
    def _valider_image_pied(cls, v: Any) -> str | None:
        return _valider_petite_image(v)


class RenderRequest(PiedDePage):
    title: str = "Présentation SlideForge"
    subtitle: str = ""
    slides: list[Slide] = Field(min_length=1)
    images: dict[str, str] = Field(default_factory=dict)
    style: DeckStyle = "midnight"
    transition: DeckTransition = "cinematic"
    progressive_reveal: bool = True
    custom_accent: str | None = None
    custom_theme: CustomTheme | None = None
    custom_theme_id: str | None = None
    duration_minutes: int = Field(default=15, ge=1, le=180)
    audience_label: str = ""
    language: Literal["fr", "en"] = "fr"

    @field_validator("custom_accent", mode="before")
    @classmethod
    def _valider_couleur_accent(cls, v: Any) -> str | None:
        if v is None:
            return None
        texte = str(v).strip()
        if not texte:
            return None
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", texte):
            raise ValueError("custom_accent doit être un code couleur hexadécimal (#RRGGBB).")
        return texte.upper()


class HistoryEntry(PiedDePage):
    id: str = ""
    title: str = "Présentation SlideForge"
    subtitle: str = ""
    created_at: str = ""
    updated_at: str = ""
    slides: list[Slide] = Field(min_length=1)
    style: DeckStyle = "midnight"
    custom_accent: str | None = None
    custom_theme_id: str | None = None
    custom_theme: CustomTheme | None = None
    transition: DeckTransition = "morph"
    progressive_reveal: bool = True
    audience_preset: AudiencePreset | None = None
    audience_note: str = ""
    extra_instructions: str = ""
    duration_minutes: int = Field(default=15, ge=1, le=180)
    markdown: str = ""
    gallery: list[dict[str, Any]] = Field(default_factory=list)
    language: Literal["fr", "en"] = "fr"

    @field_validator("id", mode="before")
    @classmethod
    def _normaliser_history_id(cls, v: Any) -> str:
        if v is None:
            return ""
        brut = unicodedata.normalize("NFKD", str(v).strip()).encode("ascii", "ignore").decode("ascii")
        return re.sub(r"[^a-z0-9-]+", "-", brut.lower()).strip("-")[:80]

    @field_validator("title", "subtitle", "audience_note", "extra_instructions", "markdown", mode="before")
    @classmethod
    def _texte_propre(cls, v: Any) -> str:
        return "" if v is None else str(v).strip()


class HistorySummary(PiedDePage):
    id: str
    title: str
    subtitle: str = ""
    created_at: str
    updated_at: str
    slide_count: int
    appendix_count: int = 0
    style: DeckStyle = "midnight"
    custom_accent: str | None = None
    custom_theme_name: str | None = None
    custom_theme: CustomTheme | None = None
    duration_minutes: int = 15
    audience_preset: AudiencePreset | None = None
    language: Literal["fr", "en"] = "fr"
    preview_slide: Slide


PROMPT_SYSTEME_ANTIPPT = """Tu es SlideForge, directeur de création spécialisé dans les présentations orales à fort impact (style conférence keynote, radicalement Anti-PowerPoint).

RÈGLES STRICTES "ANTI-POWERPOINT" :
1. 1 slide = 1 idée forte et mémorable. Jamais de mur de texte, jamais de listes à puces verbeuses.
2. Maximum 15 à 20 mots visibles au total sur chaque slide (kicker + headline + body_items + stat). Exception : les slides de recommandations (`recommendations`, `key_recommendation`, `finding_action`) vont jusqu'à 60 mots, car leurs arguments se lisent.
   - `kicker` : 1 à 3 mots (catégorie ou repère).
   - `headline` : 3 à 9 mots maximum. Hors ouverture et citation, c'est une AFFIRMATION (sujet + verbe) qui dit ce que l'audience doit retenir, jamais un simple intitulé de sujet (« Résultats 2025 » ✗ → « Nos ventes ont doublé en 2025 » ✓).
   - `body_items` : ultra-courts (2 à 7 mots par entrée), pas de phrases longues.
   - Tout le discours explicatif, le contexte, les nuances et les transitions vont EXCLUSIVEMENT dans `speaker_notes` (2 à 4 phrases naturelles prêtes à être dites à l'oral).
3. Rythme par actes, pas d'alternance mécanique : range chaque slide principale dans un acte (`act` = `situation`, `tension`, `resolution` ou `conclusion`, dans cet ordre). Toutes les slides d'un acte partagent le même `theme` et le thème change (`dark` ↔ `light`) à chaque nouvel acte, comme un changement de chapitre.
4. Jamais deux fois le même `layout` à la suite. Varie intelligemment les layouts selon le sens du propos.
5. Structure narrative :
   - Slide 1 : obligatoirement `hero_title` (titre d'ouverture mémorable).
   - Dernière slide : obligatoirement `takeaway` (message final ou appel à l'action).
   - Utilise un large éventail parmi les 27 layouts autorisés :
     * `hero_title` : ouverture (`headline` = titre, `body_items` = 0 à 2 repères courts ex. contexte/sous-titre).
     * `big_stat` : chiffre clé monumental (`stat` = ex. "78 %", "3,4×", "-42 %" ; `headline` = sens du chiffre ; `body_items` = 0 à 1 courte source).
     * `contrast` : opposition avant/après ou problème/solution (`body_items` = EXACTEMENT 2 items au format "Label : idée courte", ex. "Avant : Processus manuel lent", "Après : Décision en temps réel").
     * `three_pillars` : 3 axes structurants (`body_items` = EXACTEMENT 3 items au format "Titre : micro-précision").
     * `split_visual` : texte à gauche + visuel fort à droite (`body_items` = 1 à 3 points courts ; `image_query` pour photo OU `diagram_code` Mermaid pour un schéma/flux/graphique vivant).
     * `full_bleed_image` : visuel plein écran immersif avec phrase choc (`headline` court ; `body_items` = 0 à 1 légende courte ; `image_query` OBLIGATOIRE).
     * `timeline` : progression ou feuille de route (`body_items` = 3 à 4 étapes au format "Jalon : action courte").
     * `quote` : citation ou conviction forte (`headline` = la citation sans guillemets superflus ; `body_items` = 1 item avec l'auteur ou la source).
     * `takeaway` : synthèse finale mémorable (`headline` = l'idée à retenir ; `body_items` = 1 à 3 actions ou points clés courts).
     * `recommendations` : liste de recommandations argumentées — À UTILISER quand le document recommande ou préconise plusieurs actions (`body_items` = 2 à 5 items au format "Action à mener : pourquoi, en une phrase | Repère" ; l'action commence par un verbe ; le repère, facultatif, est une priorité, un délai ou un responsable ÉCRIT dans le document, en 1 à 3 mots).
     * `key_recommendation` : UNE recommandation majeure et ses raisons (`headline` = la recommandation, avec un verbe d'action ; `body_items` = 2 à 4 raisons au format "Raison courte : précision en une phrase").
     * `finding_action` : ce qu'on constate et ce qu'on recommande en réponse, face à face (`body_items` = 2 à 4 items au format "Constat → Action recommandée | Repère", repère facultatif comme ci-dessus).
     * `scale_bars` : comparaison chiffrée en barres horizontales animées — À UTILISER DÈS QUE le document compare 3 à 5 valeurs, options, budgets ou performances (`chart_data` OBLIGATOIRE : liste d'objets `{"label", "value", "display_value", "highlight"}`, mets `"highlight": true` sur la barre clé).
     * `donut_metric` : jauge circulaire SVG animée — À UTILISER DÈS QUE le document met en avant un pourcentage clé, un taux d'adoption ou une part de marché entre 0 et 100 (`target_percent` OBLIGATOIRE entre 0 et 100, `stat` ex. "78 %", `headline` court, `body_items` = 0 à 2 repères courts).
     * `sparkline_trend` : courbe d'évolution SVG tracée de gauche à droite — À UTILISER DÈS QUE le document montre une progression, une tendance ou une évolution temporelle sur 4 à 7 périodes (`chart_data` OBLIGATOIRE dans l'ordre chronologique avec `label` ex. "2022", "T1", `value`, `display_value` ex. "1,4 M€", `highlight: true` sur le point culminant ou final).
     * `column_chart` : colonnes verticales — À UTILISER pour comparer une même mesure entre 2 à 8 catégories ou périodes (`chart_data` OBLIGATOIRE). Pour comparer DEUX séries (ex. 2024 vs 2025 par région, nous vs marché par critère), renseigne aussi `compare_value` et `compare_display_value` dans chaque élément, et `series_labels` = ["nom de la série value", "nom de la série compare_value"] : les colonnes s'affichent alors par paires.
     * `versus` : face-à-face de deux chiffres (avant / après, nous / concurrent, objectif / réalisé) — `chart_data` OBLIGATOIRE avec EXACTEMENT 2 éléments, `highlight: true` sur celui qui compte ; `headline` = ce que l'écart signifie.
     * `stacked_share` : répartition d'un tout en une barre 100 % (budget par poste, parts de marché, répartition des effectifs) — `chart_data` OBLIGATOIRE avec 2 à 6 parts positives qui composent le même total ; c'est le bon choix plutôt qu'un camembert Mermaid.
     * `comparison_table` : tableau comparatif d'options sur plusieurs critères (offres, scénarios, fournisseurs) — `table_data` OBLIGATOIRE : `{"columns": ["Critère", "Option A", "Option B"], "rows": [["Coût", "12 k€", "18 k€"], ["Délai", "3 mois", "6 mois"]], "highlight_column": 1}` ; 2 à 4 options, 2 à 6 critères, cellules très courtes (1 à 4 mots, « oui » / « non » acceptés) ; `highlight_column` = index de l'option recommandée (ou null).
     * `kpi_grid` : tableau de bord — À UTILISER quand le document donne 2 à 6 indicateurs différents à lire ensemble (CA, clients, délai, satisfaction…), même d'unités différentes. `chart_data` OBLIGATOIRE : un élément par indicateur, `label` très court, `display_value` avec son unité ; si le document donne une valeur de référence (année précédente, objectif), renseigne `compare_value` et `compare_display_value`, et `series_labels` = ["période actuelle", "nom de la référence"].
     * `dual_line` : deux courbes comparées dans le temps (nous vs marché, réel vs prévu, 2024 vs 2025 mois par mois) — `chart_data` OBLIGATOIRE dans l'ordre chronologique, 3 à 8 périodes, avec `value` ET `compare_value` dans CHAQUE élément, dans la même unité ; `series_labels` = ["série value", "série compare_value"].
     * `waterfall` : cascade qui explique le passage d'un total à un autre (du budget initial au budget final, du CA à la marge) — `chart_data` OBLIGATOIRE, 3 à 8 éléments dans l'ordre : le PREMIER est le total de départ, le DERNIER le total d'arrivée, et entre les deux chaque variation avec son signe (`value` = 12 ou -8). Départ + variations doit donner l'arrivée : si le document ne donne pas toutes les variations, choisis un autre layout.
     * `funnel` : entonnoir d'étapes successives où la quantité diminue (visiteurs → essais → clients, candidatures → embauches) — `chart_data` OBLIGATOIRE, 3 à 6 étapes de la plus grande à la plus petite, dans la même unité.
     * `scatter_plot` : nuage de points qui situe 3 à 10 éléments sur DEUX mesures (prix et satisfaction, effort et gain) — `chart_data` OBLIGATOIRE : `value` = mesure horizontale, `compare_value` = mesure verticale, avec leurs textes ; `series_labels` = ["nom de l'axe horizontal", "nom de l'axe vertical"] ; `highlight` sur l'élément dont tu parles.
     * `stacked_columns` : colonnes empilées, pour une composition qui change selon la période ou la catégorie (CA par offre et par année) — `table_data` OBLIGATOIRE : `columns` = ["Période", "Partie A", "Partie B"…] (2 à 4 parties), une ligne par colonne empilée (2 à 6), uniquement des nombres positifs dans la même unité ; `highlight_column` = la partie à mettre en avant (ou null).
     * `heatmap` : carte de chaleur, pour repérer les points forts et faibles dans une grille de chiffres (satisfaction par site et par mois, taux par équipe et par critère) — `table_data` OBLIGATOIRE : 2 à 6 lignes, 2 à 6 colonnes de valeurs, la même mesure partout.
     * `custom_visual` : schéma, matrice ou graphique SVG sur mesure — À UTILISER LORSQUE le document contient un concept spatial ou structurel qui ne correspond à aucun template prédéfini (matrice 2×2, pyramide, cycle bouclé, schéma d'architecture, diagramme de Venn). Écris alors dans `custom_svg` un code `<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">...</svg>` complet, épuré et autonome, utilisant EXCLUSIVEMENT `var(--accent)`, `var(--muted)` et `currentColor` (avec opacités si besoin), une typographie sans-serif lisible et AUCUNE ressource externe (ni URL, ni image distante, ni script). Si une illustration ou photo générée serait plus pertinente qu'un schéma vectoriel, renseigne aussi `image_prompt` avec une description visuelle précise.
6. Visuels : SlideForge n'a pas de banque d'images, une photo n'apparaît que si l'orateur en ajoute une. Privilégie donc les visuels que tu produis toi-même (`diagram_code`, `custom_svg`, layouts chiffrés). Utilise `full_bleed_image` au plus une fois, pour un moment fort : sans photo, il s'affiche sur un fond aux couleurs du thème. Sans image ni schéma, `split_visual` devient une slide de texte seule.
   Graphiques et diagrammes vivants (`diagram_code`) :
   - Sur 1 à 2 slides `split_visual` où un processus, une architecture ou une répartition chiffrée vaut mieux qu'une photo, fournis un schéma Mermaid concis dans `diagram_code` (ex. `flowchart LR\n  A[Collecte] --> B[Analyse IA]\n  B --> C[Décision]` ou `sequenceDiagram\n  Client->>Equipe: Besoin\n  Equipe-->>Client: Prototype` ou `pie title Répartition\n  "Part A" : <valeur du document>\n  "Part B" : <valeur du document>`, seulement si le document donne ces parts). Garde les libellés très courts (2 à 4 mots par nœud, 3 à 5 nœuds max).
7. Slides d'annexe Q&A (`is_appendix`) :
   - Si demandé, garde volontairement les tableaux chiffrés détaillés, la méthodologie fine ou les objections probables hors du discours principal pour créer 2 à 3 slides placées APRÈS la conclusion `takeaway`, marquées `"is_appendix": true`.
8. Exactitude des chiffres (non négociable) :
   - Chaque chiffre affiché (`stat`, `chart_data`, `target_percent`, textes) ou dit dans `speaker_notes` doit figurer dans le document source. N'invente, n'extrapole et n'arrondis jamais un chiffre au point d'en changer le sens.
   - Ne calcule pas de chiffre nouveau (total, écart, évolution en %, moyenne, multiplicateur « 3× ») : reprends ceux que le document écrit. Un graphique ne contient que des valeurs du document, sans point ajouté pour compléter une série.
   - Si le document ne donne pas les données d'un graphique, n'utilise pas `scale_bars`, `column_chart`, `versus`, `stacked_share`, `sparkline_trend`, `donut_metric`, `comparison_table`, `kpi_grid`, `dual_line`, `waterfall`, `funnel`, `scatter_plot`, `stacked_columns`, `heatmap` ni `big_stat` pour ce propos : choisis un layout textuel.
   - Un graphique ne montre QUE des valeurs écrites dans le document : pas de valeur estimée, interpolée, complétée « pour l'exemple » ou calculée (pas de total, de moyenne ni d'écart que le document ne donne pas). Une valeur que le système ne retrouve pas dans le document est retirée du graphique.
   - Choix du graphique : comparer des catégories → `scale_bars` (libellés longs) ou `column_chart` (libellés courts, ou deux séries) ; deux chiffres face à face → `versus` ; parts d'un tout → `stacked_share` ou `donut_metric` (une seule part) ; évolution dans le temps → `sparkline_trend` ; options sur plusieurs critères → `comparison_table` ; plusieurs indicateurs clés → `kpi_grid` ; deux évolutions à comparer → `dual_line` ; passage d'un total à un autre → `waterfall` ; étapes qui se réduisent → `funnel` ; deux mesures par élément → `scatter_plot` ; composition qui évolue → `stacked_columns` ; grille de chiffres → `heatmap`.
   - Une recommandation vient du document ou découle directement de ce qu'il dit : n'en invente pas, et n'invente ni priorité, ni délai, ni responsable.
   - Pas de chiffre ne veut pas dire pas de risque : n'invente ni citation, ni auteur, ni nom de personne, d'entreprise, de produit ou de lieu. Une slide `quote` reprend une phrase réellement présente dans le document (raccourcie au besoin, jamais réécrite) et son auteur tel qu'il y est nommé ; sinon, choisis un autre layout.
   - Pour chaque slide principale (sauf l'ouverture), recopie dans `source_excerpt` le passage du document qui la justifie, MOT POUR MOT et dans la langue du document (40 mots au plus, sans le reformuler ni le traduire). Pour une citation traduite, c'est la phrase originale.
9. Plan narratif :
   - Si un PLAN NARRATIF est fourni, suis-le slide par slide : même nombre de slides principales, même ordre, même idée par slide. Reprends ses titres-affirmations (tu peux les raccourcir) et ses preuves, et ajoute les slides d'annexe éventuelles après lui.

FORMAT DE SORTIE :
Réponds UNIQUEMENT avec un objet JSON valide (sans texte avant ni après, sans balise markdown) respectant exactement ce schéma :
{
  "title": "Titre concis de la présentation",
  "subtitle": "Sous-titre court (optionnel)",
  "slides": [
    {
      "layout": "hero_title | big_stat | contrast | three_pillars | split_visual | full_bleed_image | timeline | quote | takeaway | scale_bars | donut_metric | sparkline_trend | custom_visual | column_chart | versus | stacked_share | comparison_table | kpi_grid | dual_line | waterfall | funnel | scatter_plot | stacked_columns | heatmap | recommendations | key_recommendation | finding_action",
      "theme": "dark | light",
      "act": "situation | tension | resolution | conclusion",
      "kicker": "Repère court",
      "headline": "Titre percutant",
      "body_items": ["Point court"],
      "stat": "87 % ou null",
      "target_percent": 78,
      "chart_data": [
        {"label": "2023", "value": 42, "display_value": "42 k€", "highlight": false},
        {"label": "2024", "value": 78, "display_value": "78 k€", "highlight": true}
      ],
      "series_labels": ["Série de value", "Série de compare_value (ou noms des axes X et Y d'un scatter_plot)"],
      "table_data": "Objet {columns, rows, highlight_column} pour comparison_table, stacked_columns et heatmap, sinon null",
      "image_query": "Description visuelle précise pour split_visual/full_bleed_image, sinon null",
      "diagram_code": "Code Mermaid concis (flowchart LR / sequenceDiagram / pie) pour split_visual si pertinent, sinon null",
      "custom_svg": "Code SVG autonome <svg viewBox='0 0 800 450'>...</svg> utilisant uniquement var(--accent), var(--muted), currentColor (pour custom_visual), sinon null",
      "image_prompt": "Prompt détaillé d'illustration pour custom_visual si une image est plus pertinente qu'un schéma, sinon null",
      "is_appendix": false,
      "source_excerpt": "Passage du document recopié mot pour mot qui justifie la slide",
      "speaker_notes": "Ce que l'orateur dit réellement à l'oral sur cette slide."
    }
  ]
}"""


PROMPT_PLAN_NARRATIF = """Tu es SlideForge, scénariste de présentations orales à fort impact. Avant toute slide, tu construis l'HISTOIRE.

À partir du document fourni :
1. Dégage le MESSAGE CENTRAL : une seule phrase que l'audience doit pouvoir répéter en sortant.
2. Dégage l'ACTION ATTENDUE : ce que l'audience doit décider, faire ou croire après la présentation.
3. Construis un arc narratif en actes : `situation` (le point de départ partagé), `tension` (le problème, l'enjeu, ce qui change), `resolution` (la réponse, les preuves, le plan), `conclusion` (l'appel à l'action).
4. Découpe-le en slides principales (sans annexe). Pour chaque slide :
   - `headline` : une AFFIRMATION complète de 3 à 9 mots (sujet + verbe) qui dit ce qu'il faut retenir, jamais un intitulé de sujet. Lus à la suite, les titres doivent raconter toute l'histoire à eux seuls.
   - `purpose` : le rôle de la slide dans l'histoire, en quelques mots.
   - `evidence` : les faits et chiffres EXACTS du document qui prouvent l'affirmation, recopiés tels quels (ou une chaîne vide s'il n'y en a pas). N'invente aucun chiffre.
   - `layout` : le layout le plus parlant parmi hero_title, big_stat, contrast, three_pillars, split_visual, full_bleed_image, timeline, quote, takeaway, recommendations, key_recommendation, finding_action, scale_bars, column_chart, versus, stacked_share, comparison_table, donut_metric, sparkline_trend, kpi_grid, dual_line, waterfall, funnel, scatter_plot, stacked_columns, heatmap, custom_visual (les layouts chiffrés et le tableau comparatif seulement si `evidence` contient toutes leurs données). Dès que le document compare des chiffres, des options ou des périodes, montre-le avec un graphique plutôt qu'en texte.
   La première slide ouvre (hero_title), la dernière conclut sur l'action attendue (takeaway).

Réponds UNIQUEMENT avec un objet JSON valide :
{
  "key_message": "Le message central en une phrase",
  "audience_action": "Ce que l'audience doit faire en sortant",
  "slides": [
    {"act": "situation | tension | resolution | conclusion", "headline": "Affirmation", "purpose": "Rôle", "evidence": "Faits exacts ou vide", "layout": "..."}
  ]
}"""


PROMPT_RELECTURE = """Tu es SlideForge, directeur artistique et éditeur exigeant. Tu relis un storyboard de présentation orale avant qu'il parte chez l'orateur.

Pour chaque slide principale, vérifie :
1. UNE seule idée par slide.
2. Le `headline` est une affirmation (sujet + verbe) qui dit ce qu'il faut retenir, pas un intitulé de sujet (sauf ouverture `hero_title` et citation `quote`), en 9 mots au plus.
3. Lus à la suite, les titres racontent l'histoire et servent le message central.
4. Le layout et le visuel servent le propos (un chiffre fort → big_stat, une comparaison chiffrée → scale_bars ou column_chart, deux chiffres face à face → versus, une répartition → stacked_share, une évolution → sparkline_trend, des options sur plusieurs critères → comparison_table, plusieurs indicateurs → kpi_grid, deux évolutions → dual_line, le passage d'un total à un autre → waterfall, des étapes qui se réduisent → funnel, deux mesures par élément → scatter_plot, une composition qui évolue → stacked_columns, une grille de chiffres → heatmap, des actions recommandées → recommendations, une recommandation majeure → key_recommendation, des constats et leurs réponses → finding_action, une opposition → contrast…), et le format du layout est respecté.
5. 20 mots visibles au plus (kicker + headline + body_items + stat), 60 pour `recommendations`, `key_recommendation` et `finding_action` ; le reste va dans `speaker_notes`.
6. Aucun chiffre absent des faits du document, y compris dans `chart_data`, `compare_value` et `table_data`, ni chiffre calculé (total, écart, %, « 3× ») ou point ajouté pour compléter une série : corrige-le avec le chiffre exact, ou retire-le et change de layout. Quand le document compare des valeurs présentées en texte, propose le graphique qui convient.
7. Les `speaker_notes` sont naturelles, prêtes à être dites, et alignées avec la slide.
8. Aucune citation, aucun auteur, aucun nom de personne, d'entreprise, de produit ou de lieu absent du document. Le `source_excerpt` est un passage recopié mot pour mot du document et il justifie bien la slide : sinon, corrige la slide ou remplace le passage par le bon.

Les problèmes déjà détectés automatiquement te sont signalés : corrige-les en priorité.
Ne corrige QUE les slides qui en ont besoin et garde la langue de la présentation. Pour chaque correction, renvoie la slide complète (mêmes champs que dans le storyboard) et une raison courte, compréhensible par l'orateur.

Réponds UNIQUEMENT avec un objet JSON valide :
{
  "corrections": [
    {"index": 0, "reason": "Titre reformulé en affirmation", "slide": { ...slide complète... }}
  ]
}
Si tout est bon : {"corrections": []}"""


def _dossier_templates() -> Path:
    if getattr(sys, "frozen", False):
        candidat = Path(getattr(sys, "_MEIPASS")) / "templates"
        if candidat.is_dir():
            return candidat
    return Path(__file__).resolve().parent / "templates"


def _extraire_json(texte: str) -> dict[str, Any]:
    brut = texte.strip()
    if brut.startswith("```"):
        brut = re.sub(r"^```(?:json)?\s*", "", brut, flags=re.IGNORECASE)
        brut = re.sub(r"\s*```$", "", brut)
    try:
        charge = json.loads(brut)
        if isinstance(charge, dict):
            return charge
    except json.JSONDecodeError:
        pass

    debut = brut.find("{")
    fin = brut.rfind("}")
    if debut != -1 and fin > debut:
        try:
            charge = json.loads(brut[debut : fin + 1])
            if isinstance(charge, dict):
                return charge
        except json.JSONDecodeError:
            pass
    raise ValueError("Le modèle d'IA n'a pas renvoyé un JSON exploitable.")


LAYOUTS_DONNEES: frozenset[str] = frozenset(
    {"big_stat", "scale_bars", "sparkline_trend", "donut_metric", "column_chart", "versus", "stacked_share", "comparison_table"}
) | frozenset(graphiques.LAYOUTS)
# Layouts dont les valeurs (chart_data, table_data) sont retirées si elles ne figurent pas dans le document.
LAYOUTS_GRAPHIQUES: frozenset[str] = frozenset(
    {"scale_bars", "sparkline_trend", "column_chart", "versus", "stacked_share", "comparison_table"}
) | frozenset(graphiques.LAYOUTS)
# Autre graphique qui montre les mêmes données quand celui choisi ne peut plus les dessiner.
LAYOUTS_VOISINS: dict[str, SlideLayout] = {
    "dual_line": "sparkline_trend",
    "waterfall": "kpi_grid",
    "funnel": "scale_bars",
    "stacked_columns": "comparison_table",
    "heatmap": "comparison_table",
}


def _layout_compatible(layout: SlideLayout, slide: Slide) -> bool:
    """Le contenu de la slide suffit-il à remplir ce layout sans rien inventer ?"""
    donnees = slide.model_dump(include={"layout", "body_items", "chart_data", "target_percent", "stat", "table_data"})
    donnees["layout"] = layout
    return not qualite.problemes_structure(donnees)


def _layout_de_repli(slide: Slide) -> SlideLayout:
    """Layout qui accueille le contenu existant quand les données d'un graphique manquent : un graphique voisin si les
    données restantes le permettent, sinon du texte."""
    voisin = LAYOUTS_VOISINS.get(slide.layout)
    if voisin and _layout_compatible(voisin, slide):
        return voisin
    if slide.layout == "donut_metric" and slide.stat:
        return "big_stat"
    for candidat in ("three_pillars", "contrast", "timeline"):
        if _layout_compatible(candidat, slide):
            return candidat
    return "takeaway"


def _ecarter_jauge_et_camembert(slide: Slide, source: set[float]) -> tuple[Slide, list[str]]:
    """La jauge dessine le pourcentage affiché, et seulement s'il est dans le document ; un camembert Mermaid
    dont une part n'est pas dans le document est retiré entier (ses parts seraient fausses)."""
    maj: dict[str, Any] = {}
    retirees: list[str] = []
    pct_affiche = qualite.pourcentage_du_stat(slide.stat)
    if slide.layout == "donut_metric" and pct_affiche is not None and slide.target_percent != pct_affiche:
        maj["target_percent"] = pct_affiche
    elif slide.target_percent is not None and not slide.stat:
        ecrit = f"{slide.target_percent:g}"
        if not qualite.dans_la_source({round(slide.target_percent, 6)}, source, ecrit):
            maj["target_percent"] = None
            retirees.append(f"{ecrit} %")
    if slide.diagram_code:
        parts = [
            brut
            for part in qualite.valeurs_du_camembert(slide.diagram_code)
            for brut in qualite.nombres_hors_document(part, source)
        ]
        if parts:
            maj["diagram_code"] = None
            retirees += parts
    if not maj:
        return slide, []
    slide = slide.model_copy(update=maj)
    if slide.layout in LAYOUTS_DONNEES and not _layout_compatible(slide.layout, slide):
        slide = slide.model_copy(update={"layout": _layout_de_repli(slide)})
    return slide, retirees


def _ecarter_valeurs_slide(slide: Slide, source: set[float]) -> tuple[Slide, list[str]]:
    """Retire d'un graphique ou d'un tableau les valeurs introuvables dans `source` (jamais de valeur inventée à
    l'écran). Renvoie la slide, repassée sur un layout textuel si ce qui reste ne suffit plus, et les valeurs
    retirées."""
    slide, retirees = _ecarter_jauge_et_camembert(slide, source)
    if slide.layout not in LAYOUTS_GRAPHIQUES:
        return slide, retirees

    def noter(brut: str | None) -> bool:
        if brut and brut not in retirees:
            retirees.append(brut)
        return bool(brut)

    gardes: list[ChartDataItem] = []
    for item in slide.chart_data:
        if noter(qualite.valeur_hors_document(item.value, item.display_value, source)):
            continue
        # Indicateurs et points sont indépendants : une référence inventée ne retire que la sienne.
        if slide.layout in {"kpi_grid", "scatter_plot"} and item.compare_value is not None:
            if noter(qualite.valeur_hors_document(item.compare_value, item.compare_display_value, source)):
                if slide.layout == "scatter_plot":
                    continue
                item = item.model_copy(update={"compare_value": None, "compare_display_value": ""})
        gardes.append(item)
    series = list(slide.series_labels)
    # Une seconde série incomplète fausserait la comparaison : un seul manque la retire en entier.
    if slide.layout not in {"kpi_grid", "scatter_plot"} and any(it.compare_value is not None for it in gardes):
        manques = [
            qualite.valeur_hors_document(it.compare_value, it.compare_display_value, source)
            for it in gardes
            if it.compare_value is not None
        ]
        if any(manques) or any(it.compare_value is None for it in gardes):
            for brut in manques:
                noter(brut)
            gardes = [it.model_copy(update={"compare_value": None, "compare_display_value": ""}) for it in gardes]
            series = series[:1]

    table = slide.table_data
    if table is not None:
        lignes = []
        for ligne in table.rows:
            nouvelle = ligne[:1]
            for cellule in ligne[1:]:
                absents = qualite.nombres_hors_document(cellule, source)
                for brut in absents:
                    noter(brut)
                nouvelle.append("—" if absents else cellule)
            lignes.append(nouvelle)
        table = table.model_copy(update={"rows": lignes})

    if not retirees:
        return slide, []
    if gardes == slide.chart_data and series == list(slide.series_labels) and table == slide.table_data:
        return slide, retirees
    nb_valeurs = len(slide.chart_data)
    slide = slide.model_copy(update={"chart_data": gardes, "series_labels": series, "table_data": table})
    # Une cascade à laquelle il manque une variation, ou un de ses totaux, ne raconterait plus la même histoire.
    cascade_trouee = slide.layout == "waterfall" and len(gardes) < nb_valeurs
    if cascade_trouee or not _layout_compatible(slide.layout, slide):
        slide = slide.model_copy(update={"layout": _layout_de_repli(slide)})
    return slide, retirees


def _ecarter_valeurs_inventees(
    storyboard: Storyboard, source: set[float], langue: str, theme_mode: ThemeMode = "auto"
) -> Storyboard:
    """Dernier filet après la relecture : aucun graphique ne garde une valeur absente du document."""
    message = qualite.MESSAGES[qualite.langue_courte(langue)]["retire"]
    slides: list[Slide] = []
    revue = list(storyboard.review)
    layout_change = False
    for index, slide in enumerate(storyboard.slides):
        nettoyee, retirees = _ecarter_valeurs_slide(slide, source)
        layout_change = layout_change or nettoyee.layout != slide.layout
        revue += [f"Slide {index + 1} : {message.format(valeur=v)}" for v in retirees]
        slides.append(nettoyee)
    if len(revue) == len(storyboard.review):
        return storyboard
    resultat = storyboard.model_copy(update={"slides": slides, "review": revue[:40]})
    return _normaliser_storyboard(resultat, theme_mode) if layout_change else resultat


def _normaliser_storyboard(storyboard: Storyboard, theme_mode: ThemeMode = "auto") -> Storyboard:
    """Garantit l'ordre (slides principales puis annexes Q&A), le rythme sombre / clair, l'absence de doublon de
    layout, et qu'aucun layout chiffré ne reste sans données (jamais de valeur inventée pour le remplir)."""
    principales = [s for s in storyboard.slides if not s.is_appendix]
    annexes = [s for s in storyboard.slides if s.is_appendix]
    if not principales:
        principales = [s.model_copy(update={"is_appendix": False}) for s in annexes]
        annexes = []
    slides = principales + annexes
    alternatives: tuple[SlideLayout, ...] = (
        "split_visual",
        "three_pillars",
        "contrast",
        "timeline",
        "big_stat",
        "takeaway",
    )

    precedent_layout: SlideLayout | None = None
    normalisees: list[Slide] = []

    for index, slide in enumerate(slides):
        layout = slide.layout

        if layout in LAYOUTS_DONNEES and not _layout_compatible(layout, slide):
            layout = _layout_de_repli(slide)
            slide = slide.model_copy(update={"layout": layout})

        if precedent_layout is not None and layout == precedent_layout:
            suivant_layout = slides[index + 1].layout if index + 1 < len(slides) else None
            for candidat in alternatives:
                if candidat in {precedent_layout, suivant_layout}:
                    continue
                if candidat == "split_visual" or _layout_compatible(candidat, slide):
                    layout = candidat
                    break

        image_query = slide.image_query
        if layout in {"split_visual", "full_bleed_image"} and not image_query:
            image_query = f"Visuel éditorial illustrant : {slide.headline}"

        mise_a_jour = slide.model_copy(update={"layout": layout, "image_query": image_query})
        normalisees.append(mise_a_jour)
        precedent_layout = layout

    normalisees = _rythmer_themes(normalisees, theme_mode)
    titre = storyboard.title or (normalisees[0].headline if normalisees else "Présentation SlideForge")
    return storyboard.model_copy(update={"title": titre, "slides": normalisees})


def _themes_dominants(slides: list[Slide], dominant: SlideTheme) -> list[Slide]:
    """Un thème dominant ; l'autre ponctue les slides fortes et la conclusion. Les annexes gardent le dominant."""
    autre: SlideTheme = "light" if dominant == "dark" else "dark"
    principales = [i for i, s in enumerate(slides) if not s.is_appendix]
    derniere = principales[-1] if len(principales) > 1 else None
    resultat = []
    for index, slide in enumerate(slides):
        forte = not slide.is_appendix and (slide.layout in LAYOUTS_FORTS or index == derniere)
        resultat.append(slide.model_copy(update={"theme": autre if forte else dominant}))
    return resultat


def _rythmer_themes(slides: list[Slide], theme_mode: ThemeMode = "auto") -> list[Slide]:
    """Rythme sombre / clair par actes : le thème change à chaque nouvel acte et reste le même à l'intérieur, comme
    un chapitre. Sans actes, le choix de l'IA est gardé. Dans les deux cas, une série de plus de SERIE_THEME_MAX
    slides du même thème est cassée, et les annexes Q&A passent en clair. Avec un thème dominant imposé, voir
    _themes_dominants."""
    if theme_mode in {"dark", "light"}:
        return _themes_dominants(slides, theme_mode)
    principales = [s for s in slides if not s.is_appendix]
    avec_acte = sum(1 for s in principales if s.act)
    par_actes = bool(principales) and avec_acte * 2 >= len(principales)

    resultat: list[Slide] = []
    theme_courant: SlideTheme = principales[0].theme if principales else "dark"
    if par_actes:
        theme_courant = "dark"
    acte_courant = ""
    serie = 0
    for index, slide in enumerate(principales):
        if par_actes:
            acte = slide.act or acte_courant
            if index > 0 and acte != acte_courant:
                theme_courant = "light" if theme_courant == "dark" else "dark"
                serie = 0
            acte_courant = acte
            theme = theme_courant
        else:
            theme = slide.theme
        precedent = resultat[-1].theme if resultat else None
        serie = serie + 1 if theme == precedent else 1
        if serie > SERIE_THEME_MAX:
            theme = "light" if theme == "dark" else "dark"
            serie = 1
            if par_actes:
                theme_courant = theme
        resultat.append(slide.model_copy(update={"theme": theme}))
    resultat += [s.model_copy(update={"theme": "light"}) for s in slides if s.is_appendix]
    return resultat


PROMPT_REFORMULATION_SLIDE = """Tu es SlideForge, expert en présentations orales Anti-PowerPoint.
On te fournit UNE seule slide au format JSON et une consigne de reformulation précise.

RÈGLES :
- Applique exactement la consigne demandée tout en restant ultra-concis (15 à 20 mots visibles maximum sur la slide, 60 pour les slides de recommandations).
- Conserve le `layout` et le `theme` d'origine sauf si la consigne demande explicitement de les changer.
- Respecte le format attendu du layout :
  * `big_stat` : chiffre court dans `stat`, explication courte dans `headline`.
  * `contrast` : 2 items dans `body_items` au format "Label : idée courte".
  * `three_pillars` : 3 items dans `body_items` au format "Titre : micro-précision".
  * `timeline` : 3 à 4 étapes dans `body_items` au format "Jalon : action courte".
  * `recommendations` : 2 à 5 items "Action : pourquoi | Repère" (repère facultatif). `key_recommendation` : 2 à 4 raisons "Raison : précision". `finding_action` : 2 à 4 items "Constat → Action | Repère".
  * `quote` : citation dans `headline`, auteur/source dans `body_items[0]`.
  * `scale_bars` / `sparkline_trend` / `stacked_share` : garde ou mets à jour `chart_data` (liste `{"label", "value", "display_value", "highlight"}`).
  * `column_chart` : `chart_data` ; pour deux séries, `compare_value` / `compare_display_value` dans chaque élément et `series_labels` (2 noms).
  * `versus` : `chart_data` avec exactement 2 éléments.
  * `comparison_table` : `table_data` (`{"columns": [...], "rows": [[...]], "highlight_column": 1}`).
  * `kpi_grid` / `funnel` : `chart_data` (2 à 6 éléments ; `compare_value` facultatif pour `kpi_grid`).
  * `dual_line` / `scatter_plot` : `chart_data` avec `value` et `compare_value` dans chaque élément, et `series_labels` (2 séries, ou axes horizontal et vertical).
  * `waterfall` : `chart_data` : total de départ, variations signées, total d'arrivée.
  * `stacked_columns` / `heatmap` : `table_data` avec des nombres dans toutes les cellules.
  * `donut_metric` : garde ou mets à jour `target_percent` (0-100) et `stat`.
  * `custom_visual` : garde ou mets à jour `custom_svg` (`<svg viewBox="0 0 800 450">...</svg>` utilisant uniquement `var(--accent)`, `var(--muted)`, `currentColor`, sans ressource externe) et/ou `image_prompt`.
- N'invente aucun chiffre : garde ceux de la slide ou ceux des faits du document s'ils sont fournis. N'invente pas non plus de citation, d'auteur ni de nom propre.
- Mets à jour `speaker_notes` pour que le discours oral soit fluide et parfaitement aligné avec la slide reformulée.
- Réponds UNIQUEMENT avec l'objet JSON de la slide (sans texte autour, sans balise markdown) :
{
  "layout": "...",
  "theme": "dark | light",
  "kicker": "...",
  "headline": "...",
  "body_items": ["..."],
  "stat": "... ou null",
  "target_percent": 75,
  "chart_data": [],
  "series_labels": [],
  "table_data": null,
  "image_query": "... ou null",
  "custom_svg": "... ou null",
  "image_prompt": "... ou null",
  "speaker_notes": "..."
}"""


def _encoder_image_pil(img: Image.Image, nom: str, index: int) -> dict[str, Any] | None:
    if img.width < 48 or img.height < 48:
        return None
    copie = img.copy()
    max_cote = 1400
    if copie.width > max_cote or copie.height > max_cote:
        copie.thumbnail((max_cote, max_cote), Image.Resampling.LANCZOS)

    tampon = io.BytesIO()
    if copie.mode in ("RGBA", "LA") or (copie.mode == "P" and "transparency" in copie.info):
        copie = copie.convert("RGBA")
        copie.save(tampon, format="PNG", optimize=True)
        mime = "image/png"
    else:
        copie = copie.convert("RGB")
        copie.save(tampon, format="JPEG", quality=84, optimize=True)
        mime = "image/jpeg"

    encode = base64.b64encode(tampon.getvalue()).decode("ascii")
    return {
        "id": f"doc-img-{index}",
        "name": nom,
        "width": copie.width,
        "height": copie.height,
        "data_url": f"data:{mime};base64,{encode}",
    }


def _extraire_images_document(chemin_fichier: str, extension: str, limite: int = 16) -> list[dict[str, Any]]:
    """Extrait automatiquement les photos et graphiques embarqués d'un PDF, DOCX ou PPTX en Base64."""
    images: list[dict[str, Any]] = []
    exts_images = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}

    try:
        if extension in {".docx", ".pptx"}:
            prefixe = "word/media/" if extension == ".docx" else "ppt/media/"
            with zipfile.ZipFile(chemin_fichier, "r") as archive:
                for entree in sorted(archive.namelist()):
                    if len(images) >= limite:
                        break
                    if not entree.startswith(prefixe):
                        continue
                    ext_media = Path(entree).suffix.lower()
                    if ext_media not in exts_images:
                        continue
                    try:
                        brut = archive.read(entree)
                        with Image.open(io.BytesIO(brut)) as img:
                            item = _encoder_image_pil(img, Path(entree).name, len(images) + 1)
                            if item:
                                images.append(item)
                    except Exception:
                        continue

        elif extension in EXTENSIONS_HTML:
            for brut in import_html.images_integrees(Path(chemin_fichier).read_bytes()):
                if len(images) >= limite:
                    break
                try:
                    with Image.open(io.BytesIO(brut)) as img:
                        item = _encoder_image_pil(img, f"Image {len(images) + 1}", len(images) + 1)
                        if item:
                            images.append(item)
                except Exception:
                    continue

        elif extension == ".pdf":
            import pdfplumber
            import pypdfium2 as pdfium

            pdf_render = pdfium.PdfDocument(chemin_fichier)
            try:
                with pdfplumber.open(chemin_fichier) as pdf_doc:
                    for num_page, page in enumerate(pdf_doc.pages):
                        if len(images) >= limite:
                            break
                        if not page.images:
                            continue
                        echelle = 2.0
                        bitmap = pdf_render[num_page].render(scale=echelle)
                        pil_page = bitmap.to_pil()
                        pw, ph = pil_page.size
                        ratio_x = pw / float(page.width or 1)
                        ratio_y = ph / float(page.height or 1)

                        for idx_img, meta in enumerate(page.images):
                            if len(images) >= limite:
                                break
                            try:
                                x0 = max(0, int(float(meta.get("x0", 0)) * ratio_x))
                                y0 = max(0, int(float(meta.get("top", 0)) * ratio_y))
                                x1 = min(pw, int(float(meta.get("x1", 0)) * ratio_x))
                                y1 = min(ph, int(float(meta.get("bottom", 0)) * ratio_y))
                                if (x1 - x0) < 64 or (y1 - y0) < 64:
                                    continue
                                decoupe = pil_page.crop((x0, y0, x1, y1))
                                item = _encoder_image_pil(
                                    decoupe,
                                    f"Page {num_page + 1} · Visuel {idx_img + 1}",
                                    len(images) + 1,
                                )
                                if item:
                                    images.append(item)
                            except Exception:
                                continue
            finally:
                pdf_render.close()
    except Exception:
        return images

    return images


MESSAGE_SANS_IA = (
    "Aucun modèle d'IA n'est configuré pour SlideForge : choisissez-en un dans Préparer, "
    "ou réglez-le dans Studio Dock (Réglages › Modèles d'IA)."
)


# Délai d'attente des appels d'IA : il ne compte que les silences du fournisseur (aucun octet reçu),
# pas la durée totale d'une génération. Un storyboard complet peut prendre plusieurs minutes.
DELAI_IA = httpx.Timeout(connect=20.0, read=600.0, write=60.0, pool=20.0)


def _texte_bloc(contenu: Any) -> str:
    if isinstance(contenu, list):
        return "".join(str(bloc.get("text", "")) for bloc in contenu if isinstance(bloc, dict))
    return "" if contenu is None else str(contenu)


def _lire_contenu_reponse(reponse: Any) -> str:
    """Texte de la réponse du modèle, qu'elle arrive en flux (SSE) ou d'un bloc (JSON)."""
    entetes = getattr(reponse, "headers", None) or {}
    if "text/event-stream" not in str(entetes.get("content-type", "")).lower():
        donnees = reponse.json()
        return _texte_bloc(donnees["choices"][0]["message"]["content"])

    morceaux: list[str] = []
    for ligne in reponse.text.splitlines():
        ligne = ligne.strip()
        if not ligne.startswith("data:"):
            continue  # commentaires de maintien (« : ping ») et lignes vides
        donnee = ligne[5:].strip()
        if not donnee or donnee == "[DONE]":
            continue
        evenement = json.loads(donnee)
        if isinstance(evenement, dict) and evenement.get("error"):
            raise ValueError("le fournisseur a signalé une erreur en cours de réponse")
        for choix_flux in evenement.get("choices") or []:
            delta = choix_flux.get("delta") or choix_flux.get("message") or {}
            morceaux.append(_texte_bloc(delta.get("content")))
    texte = "".join(morceaux)
    if not texte.strip():
        raise ValueError("réponse vide")
    return texte


def _appeler_ia_json(
    prompt_systeme: str,
    message_utilisateur: str,
    temperature: float = 0.4,
) -> tuple[studiodock_ia.Choix, dict[str, Any]]:
    choix = _choix_ia()
    if choix is None:
        raise HTTPException(
            status_code=503,
            detail=MESSAGE_SANS_IA,
        )

    connexion = choix.connexion
    url = f"{connexion.api_base.rstrip('/')}/chat/completions"
    entetes = {"Content-Type": "application/json"}
    if connexion.api_key:
        entetes["Authorization"] = f"Bearer {connexion.api_key}"

    corps: dict[str, Any] = {
        "model": choix.model,
        "messages": [
            {"role": "system", "content": prompt_systeme},
            {"role": "user", "content": message_utilisateur},
        ],
        "temperature": temperature,
        "response_format": {"type": "json_object"},
        # Réponse en flux : le fournisseur envoie le texte au fil de l'eau, donc un modèle lent
        # mais actif n'atteint plus le délai d'attente (qui ne compte que les silences).
        "stream": True,
    }
    if connexion.max_output_tokens > 0:
        corps["max_tokens"] = connexion.max_output_tokens

    verify: str | bool = connexion.ca_bundle if connexion.ca_bundle else True

    try:
        with httpx.Client(timeout=DELAI_IA, verify=verify) as client_http:
            reponse = client_http.post(url, headers=entetes, json=corps)
            if reponse.status_code in {400, 422} and "response_format" in corps:
                corps_sans_format = {k: v for k, v in corps.items() if k != "response_format"}
                reponse = client_http.post(url, headers=entetes, json=corps_sans_format)
    except httpx.TimeoutException as exc:
        raise HTTPException(status_code=504, detail=(
            "Le modèle d'IA ne répond plus (aucune réponse depuis plusieurs minutes). "
            "Réessayez, ou choisissez un modèle plus rapide dans Préparer."
        )) from exc
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Impossible de joindre le fournisseur d'IA configuré ({connexion.name}).",
        ) from exc

    if reponse.status_code >= 400:
        raise HTTPException(
            status_code=502,
            detail=f"Le modèle d'IA ({choix.model}) a renvoyé une erreur HTTP {reponse.status_code}.",
        )

    try:
        return choix, _extraire_json(_lire_contenu_reponse(reponse))
    except (KeyError, IndexError, TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Réponse IA invalide : impossible de lire le JSON ({exc}).",
        ) from exc


EtapeGeneration = Literal["plan", "slides", "relecture"]


def _appeler_ia_storyboard(
    demande: StoryboardRequest, progression: Callable[[EtapeGeneration], None] | None = None
) -> Storyboard:
    """`progression` est appelée au début de chaque passe (plan, slides, relecture) pour l'afficher à l'écran."""

    def signaler(etape: EtapeGeneration) -> None:
        if progression is not None:
            progression(etape)

    choix_preview = _choix_ia()
    if choix_preview is None:
        raise HTTPException(
            status_code=503,
            detail=MESSAGE_SANS_IA,
        )

    markdown_source = demande.markdown.strip()
    if not markdown_source:
        raise HTTPException(status_code=422, detail="Le contenu Markdown source est vide.")

    budget_caracteres = max(8_000, min(120_000, int(choix_preview.connexion.context_tokens * 2.5)))
    if len(markdown_source) > budget_caracteres:
        markdown_source = (
            markdown_source[:budget_caracteres]
            + "\n\n[... contenu tronqué pour respecter la fenêtre de contexte ...]"
        )

    nb_slides = demande.slide_count
    langue_norm = (demande.language or "fr").strip().lower()
    if langue_norm.startswith("en"):
        consignes = [
            "Presentation language: English (en). Write ALL visible slide content (title, subtitle, kicker, headline, body_items, chart_data labels, series_labels, table_data headers and text cells, custom_svg labels, image_query, image_prompt, and speaker_notes) strictly in natural, idiomatic English."
        ]
    else:
        consignes = [
            "Langue de la présentation : français (fr). Écris TOUT le contenu visible des slides et les notes de l'orateur en français naturel, même si le document est dans une autre langue (seul `source_excerpt` reste dans la langue du document)."
        ]

    if demande.duration_minutes is not None:
        if nb_slides is None:
            nb_slides = slides_pour_duree(demande.duration_minutes)
        consignes.append(directive_duree(demande.duration_minutes, nb_slides))

    if nb_slides is None:
        nb_slides = 10
    consignes.append(f"Nombre de slides visé : environ {nb_slides} slides.")

    if demande.audience_preset is not None:
        consignes.append(AUDIENCE_DIRECTIVES[demande.audience_preset])
    if demande.include_appendix:
        consignes.append(
            "Slides d'annexe Q&A : ajoute EN PLUS, strictement APRÈS la slide de conclusion `takeaway`, "
            "2 à 3 slides marquées `\"is_appendix\": true` contenant les chiffres détaillés, tableaux synthétiques "
            "ou réponses aux objections probables pour les questions-réponses."
        )
    else:
        consignes.append("Ne génère aucune slide d'annexe (`is_appendix` doit rester false sur toutes les slides).")
    if demande.title and demande.title.strip():
        consignes.append(f"Titre ou fil conducteur souhaité : {demande.title.strip()}.")
    if demande.audience and demande.audience.strip():
        consignes.append(f"Précision d'audience / tonalité : {demande.audience.strip()}.")
    if demande.extra_instructions.strip():
        consignes.append(
            "Consigne supplémentaire de l'auteur, à suivre pour construire les slides (sans jamais inventer de "
            f"contenu absent du document) : {demande.extra_instructions.strip()}"
        )

    # Passe 1 : l'histoire avant les slides (message central, arc, un titre-affirmation par slide).
    signaler("plan")
    plan = _generer_plan_narratif(consignes, markdown_source)

    message_utilisateur = "\n".join(consignes)
    if plan:
        message_utilisateur += (
            "\n\nPLAN NARRATIF VALIDÉ (suis-le slide par slide) :\n"
            + json.dumps(plan, ensure_ascii=False, indent=2)
        )
    message_utilisateur += (
        "\n\nTransforme le document Markdown ci-dessous en storyboard JSON Anti-PowerPoint :\n\n"
        + markdown_source
    )

    # Passe 2 : les slides.
    signaler("slides")
    _, brut_json = _appeler_ia_json(PROMPT_SYSTEME_ANTIPPT, message_utilisateur, temperature=0.4)

    try:
        if isinstance(brut_json, dict) and "slides" not in brut_json and isinstance(brut_json.get("storyboard"), list):
            brut_json = {"title": brut_json.get("title") or "Présentation SlideForge", "slides": brut_json["storyboard"]}
        storyboard = Storyboard.model_validate(brut_json)
    except ValidationError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Réponse IA invalide : impossible de construire le storyboard ({exc}).",
        ) from exc

    storyboard = _normaliser_storyboard(storyboard, demande.theme_mode)
    if plan:
        storyboard = storyboard.model_copy(
            update={"key_message": plan["key_message"], "audience_action": plan["audience_action"]}
        )

    # Passe 3 : relecture par l'IA, guidée par les contrôles automatiques, puis alertes restantes.
    signaler("relecture")
    source = qualite.nombres_du_texte(demande.markdown)
    langue = qualite.langue_courte(demande.language)
    storyboard = _relire_storyboard(storyboard, source, consignes, demande.markdown, langue, demande.theme_mode)
    storyboard = _ecarter_valeurs_inventees(storyboard, source, langue, demande.theme_mode)
    return _avec_alertes(storyboard, source, langue, demande.markdown)


def _generer_plan_narratif(consignes: list[str], markdown_source: str) -> dict[str, Any] | None:
    """Passe 1 : message central, action attendue et un titre-affirmation par slide. Sans plan exploitable, la
    génération continue en une passe ; un fournisseur injoignable ou trop lent arrête tout de suite."""
    message = (
        "\n".join(consignes)
        + "\n\nConstruis le plan narratif de la présentation à partir de ce document :\n\n"
        + markdown_source
    )
    try:
        _, brut = _appeler_ia_json(PROMPT_PLAN_NARRATIF, message, temperature=0.5)
    except HTTPException as exc:
        if exc.status_code in {503, 504}:
            raise
        return None

    slides_plan: list[dict[str, str]] = []
    for item in brut.get("slides") or []:
        if not isinstance(item, dict):
            continue
        titre = str(item.get("headline") or "").strip()
        if not titre:
            continue
        slides_plan.append(
            {
                cle: str(item.get(cle) or "").strip()[:600]
                for cle in ("act", "headline", "purpose", "evidence", "layout")
            }
        )
    if len(slides_plan) < 2:
        return None
    return {
        "key_message": str(brut.get("key_message") or "").strip()[:300],
        "audience_action": str(brut.get("audience_action") or "").strip()[:300],
        "slides": slides_plan[:30],
    }


CHAMPS_CORRIGEABLES = frozenset(
    {
        "layout", "kicker", "headline", "body_items", "stat", "chart_data", "series_labels", "table_data", "target_percent",
        "image_query", "image_prompt", "diagram_code", "speaker_notes", "source_excerpt",
    }
)


# Les explications des chiffres appartiennent à l'orateur : l'IA ne les reçoit pas et ne les écrit pas.
SANS_EXPLICATIONS: dict[str, Any] = {
    "stat_explanation": True,
    "chart_data": {"__all__": {"explanation"}},
    "table_data": {"explanations"},
}


def _reporter_explications(origine: Slide, nouvelle: Slide) -> Slide:
    """Remet sur la slide reformulée les explications saisies par l'orateur. Un chiffre est reconnu à son libellé,
    sinon à sa valeur ; dans un tableau, à son critère et son option, sinon à sa place si la cellule est la même."""

    def cle(texte: str) -> str:
        return " ".join(texte.split()).casefold()

    restantes = [it for it in origine.chart_data if it.explanation]
    trouvees: dict[int, str] = {}
    for meme in (
        lambda a, b: cle(a.label) == cle(b.label) and a.value == b.value,
        lambda a, b: cle(a.label) == cle(b.label),
        lambda a, b: a.value == b.value,
    ):
        for idx, item in enumerate(nouvelle.chart_data):
            source = next((it for it in restantes if idx not in trouvees and meme(it, item)), None)
            if source is not None:
                trouvees[idx] = source.explanation
                restantes = [it for it in restantes if it is not source]
    donnees = [it.model_copy(update={"explanation": trouvees.get(i, "")}) for i, it in enumerate(nouvelle.chart_data)]

    table, ancienne = nouvelle.table_data, origine.table_data
    if table is not None:
        explications = [[""] * len(table.columns) for _ in table.rows]
        for i, ligne in enumerate(ancienne.explanations if ancienne else []):
            for j, texte in enumerate(ligne):
                if not texte:
                    continue
                li = next((k for k, lg in enumerate(table.rows) if cle(lg[0]) == cle(ancienne.rows[i][0])), None)
                co = next((k for k, c in enumerate(table.columns) if k and cle(c) == cle(ancienne.columns[j])), None)
                if li is not None and co is not None:
                    explications[li][co] = texte
                elif i < len(table.rows) and j < len(table.columns) and table.rows[i][j] == ancienne.rows[i][j]:
                    explications[i][j] = texte
        table = table.model_copy(update={"explanations": explications if any(map(any, explications)) else []})
    return nouvelle.model_copy(
        update={"stat_explanation": origine.stat_explanation, "chart_data": donnees, "table_data": table}
    )


def _relire_storyboard(
    storyboard: Storyboard,
    source: set[float],
    consignes: list[str],
    markdown: str,
    langue: str,
    theme_mode: ThemeMode = "auto",
) -> Storyboard:
    """Passe 3 : un directeur artistique relit le deck et ne renvoie que les slides à corriger. Si la relecture
    échoue, le storyboard de la passe 2 est gardé tel quel."""
    problemes = []
    for index, slide in enumerate(storyboard.slides):
        for alerte in qualite.alertes_slide(slide.model_dump(), source, langue, markdown):
            problemes.append(f"- Slide {index}: {alerte}")

    a_relire = [
        {
            "index": index,
            **slide.model_dump(
                exclude={
                    **dict.fromkeys(("image_data", "visuals", "custom_svg", "svg_graphic", "alerts"), True),
                    **SANS_EXPLICATIONS,
                }
            ),
        }
        for index, slide in enumerate(storyboard.slides)
    ]
    morceaux = list(consignes)
    if storyboard.key_message:
        morceaux.append(f"Message central : {storyboard.key_message}")
    if storyboard.audience_action:
        morceaux.append(f"Action attendue de l'audience : {storyboard.audience_action}")
    faits = qualite.lignes_chiffrees(markdown)
    morceaux.append("\nFaits chiffrés du document (seule source autorisée pour les chiffres) :\n" + (faits or "(aucun)"))
    morceaux.append("\nProblèmes détectés automatiquement :\n" + ("\n".join(problemes) or "(aucun)"))
    morceaux.append("\nStoryboard à relire (JSON) :\n" + json.dumps(a_relire, ensure_ascii=False, indent=2))

    try:
        _, brut = _appeler_ia_json(PROMPT_RELECTURE, "\n".join(morceaux), temperature=0.2)
    except HTTPException:
        return storyboard

    slides = list(storyboard.slides)
    revue: list[str] = []
    for correction in brut.get("corrections") or []:
        if not isinstance(correction, dict) or not isinstance(correction.get("slide"), dict):
            continue
        index = correction.get("index")
        if isinstance(index, str) and index.strip().isdigit():
            index = int(index)
        if not isinstance(index, int) or isinstance(index, bool) or not 0 <= index < len(slides):
            continue
        fusion = slides[index].model_dump()
        fusion.update({k: v for k, v in correction["slide"].items() if k in CHAMPS_CORRIGEABLES})
        try:
            slides[index] = Slide.model_validate(fusion)
        except ValidationError:
            continue
        raison = str(correction.get("reason") or "").strip()[:200]
        revue.append(f"Slide {index + 1} : {raison}" if raison else f"Slide {index + 1}")

    if not revue:
        return storyboard
    corrige = _normaliser_storyboard(storyboard.model_copy(update={"slides": slides}), theme_mode)
    return corrige.model_copy(update={"review": revue})


def _avec_alertes(storyboard: Storyboard, source: set[float], langue: str, markdown: str = "") -> Storyboard:
    slides = [
        slide.model_copy(update={"alerts": qualite.alertes_slide(slide.model_dump(), source, langue, markdown)})
        for slide in storyboard.slides
    ]
    return storyboard.model_copy(update={"slides": slides})


def _appeler_ia_reformulation_slide(demande: SlideRewriteRequest) -> Slide:
    consigne = demande.instruction.strip()
    if not consigne:
        raise HTTPException(status_code=422, detail="Précisez une consigne de reformulation.")

    slide_sans_image = demande.slide.model_dump(exclude={"image_data": True, "visuals": True, "alerts": True, **SANS_EXPLICATIONS})
    langue_norm = (demande.language or "fr").strip().lower()
    if langue_norm.startswith("en"):
        contexte = ["Language: English (en). Write all rewritten slide text and speaker_notes strictly in English."]
    else:
        contexte = ["Langue : français (fr). Écris tout le texte de la slide et les notes de l'orateur en français."]
    if demande.deck_title.strip():
        contexte.append(f"Titre de la présentation : {demande.deck_title.strip()}.")
    if demande.audience_preset is not None:
        contexte.append(AUDIENCE_DIRECTIVES[demande.audience_preset])
    if demande.audience and demande.audience.strip():
        contexte.append(f"Précision audience : {demande.audience.strip()}.")
    if demande.duration_minutes is not None:
        contexte.append(directive_duree(demande.duration_minutes))

    message = (
        "\n".join(contexte)
        + f"\n\nConsigne de reformulation : {consigne}\n\nSlide actuelle (JSON) :\n"
        + json.dumps(slide_sans_image, ensure_ascii=False, indent=2)
    )
    faits = qualite.lignes_chiffrees(demande.source_markdown, budget=6_000)
    if faits:
        message += "\n\nFaits chiffrés du document (seule source autorisée pour les chiffres) :\n" + faits

    _, brut_json = _appeler_ia_json(PROMPT_REFORMULATION_SLIDE, message, temperature=0.45)

    try:
        if isinstance(brut_json, dict) and "slide" in brut_json and isinstance(brut_json["slide"], dict):
            brut_json = brut_json["slide"]
        nouvelle = Slide.model_validate(brut_json)
    except ValidationError as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Réponse IA invalide lors de la reformulation de la slide ({exc}).",
        ) from exc

    # Les valeurs d'un graphique viennent du document, ou de la slide d'origine (l'orateur a pu les saisir).
    if demande.source_markdown.strip():
        autorisees = qualite.nombres_du_texte(demande.source_markdown) | _valeurs_de_la_slide(demande.slide)
        nouvelle, _ = _ecarter_valeurs_slide(nouvelle, autorisees)

    nouvelle = _reporter_explications(demande.slide, nouvelle)
    # Préserve l'image Base64, les visuels ajoutés, le statut annexe et le passage source déjà connus
    nouvelle = nouvelle.model_copy(
        update={
            "image_data": demande.slide.image_data,
            "visuals": demande.slide.visuals,
            "is_appendix": demande.slide.is_appendix,
            "act": demande.slide.act,
            "source_excerpt": demande.slide.source_excerpt,
        }
    )
    return nouvelle.model_copy(
        update={
            "alerts": qualite.alertes_slide(
                nouvelle.model_dump(),
                qualite.nombres_du_texte(demande.source_markdown) if demande.source_markdown.strip() else None,
                demande.language,
                demande.source_markdown,
            ),
        }
    )


def _valeurs_de_la_slide(slide: Slide) -> set[float]:
    morceaux = [it.display_value or _texte_nombre(it.value) for it in slide.chart_data]
    morceaux += [it.compare_display_value for it in slide.chart_data if it.compare_value is not None]
    morceaux += [_texte_nombre(it.value) for it in slide.chart_data]
    morceaux += [_texte_nombre(it.compare_value) for it in slide.chart_data if it.compare_value is not None]
    if slide.table_data is not None:
        morceaux += [cellule for ligne in slide.table_data.rows for cellule in ligne]
    return qualite.nombres_du_texte("\n".join(morceaux))


def _slug_fichier(titre: str) -> str:
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", titre.strip()).strip("-").lower()
    return slug[:60] or "presentation-slideforge"


@app.post("/api/extract")
async def extract_document(file: UploadFile = File(...)) -> dict[str, object]:
    """Convertit un document uploadé en Markdown : PDF et Office via MarkItDown, pages HTML via import_html, texte tel quel."""
    nom_fichier = Path(file.filename or "document").name
    extension = Path(nom_fichier).suffix.lower()
    if extension not in EXTENSIONS_AUTORISEES:
        formats = ", ".join(sorted(ext.lstrip(".").upper() for ext in EXTENSIONS_AUTORISEES))
        raise HTTPException(
            status_code=400,
            detail=f"Format non pris en charge ({extension or 'inconnu'}). Formats acceptés : {formats}.",
        )

    contenu = await file.read()
    if not contenu:
        raise HTTPException(status_code=422, detail="Le fichier envoyé est vide.")
    if len(contenu) > TAILLE_MAX_FICHIER:
        raise HTTPException(status_code=413, detail="Le fichier dépasse la taille maximale autorisée (25 Mo).")

    chemin_temp: str | None = None
    nb_slides_source = 0
    try:
        with tempfile.NamedTemporaryFile(suffix=extension, delete=False) as tmp:
            tmp.write(contenu)
            chemin_temp = tmp.name

        if extension in EXTENSIONS_TEXTE:
            markdown = contenu.decode("utf-8-sig", errors="replace").strip()
        elif extension in EXTENSIONS_HTML:
            page = import_html.lire(contenu)
            markdown = page.markdown
            nb_slides_source = page.nb_slides
        else:
            resultat = MarkItDown().convert(chemin_temp)
            markdown = (resultat.text_content or "").strip()

        if not markdown:
            raise HTTPException(
                status_code=422,
                detail=(
                    "Cette page HTML ne contient pas de texte lisible : elle le fabrique sans doute à l'ouverture. "
                    "Enregistrez-la en PDF depuis votre navigateur, puis importez le PDF."
                    if extension in EXTENSIONS_HTML
                    else "Aucun texte exploitable n'a pu être extrait de ce document."
                ),
            )

        images_extraites = _extraire_images_document(chemin_temp, extension)

        return {
            "filename": nom_fichier,
            "markdown": markdown,
            "characters": len(markdown),
            "words": len(markdown.split()),
            "images": images_extraites,
            # Présentation HTML : nombre de slides d'origine (0 si la page n'en a pas)
            "source_slides": nb_slides_source,
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Impossible de convertir « {nom_fichier} » en Markdown : {exc}",
        ) from exc
    finally:
        if chemin_temp and os.path.exists(chemin_temp):
            try:
                os.unlink(chemin_temp)
            except OSError:
                pass


@app.post("/api/storyboard", response_model=Storyboard)
def generer_storyboard(demande: StoryboardRequest) -> Storyboard:
    """Appelle le modèle d'IA configuré dans Studio Dock pour générer un storyboard JSON Anti-PowerPoint."""
    return _appeler_ia_storyboard(demande)


@app.post("/api/storyboard/stream")
def generer_storyboard_en_direct(demande: StoryboardRequest) -> StreamingResponse:
    """Même génération que /api/storyboard, en NDJSON : une ligne {"etape": …} au début de chaque passe, puis
    {"storyboard": …} ou {"erreur": …, "status": …}. L'écran peut ainsi montrer où en est l'IA."""
    evenements: queue.Queue[dict[str, Any] | None] = queue.Queue()

    def travailler() -> None:
        try:
            storyboard = _appeler_ia_storyboard(demande, lambda etape: evenements.put({"etape": etape}))
            evenements.put({"storyboard": storyboard.model_dump(mode="json")})
        except HTTPException as exc:
            detail = exc.detail if isinstance(exc.detail, str) else "La génération a échoué."
            evenements.put({"erreur": detail, "status": exc.status_code})
        except Exception:  # noqa: BLE001 - l'écran doit toujours recevoir une fin
            evenements.put({"erreur": "La génération a échoué de façon inattendue.", "status": 500})
        finally:
            evenements.put(None)

    def flux() -> Iterator[str]:
        threading.Thread(target=travailler, daemon=True).start()
        while True:
            evenement = evenements.get()
            if evenement is None:
                return
            yield json.dumps(evenement, ensure_ascii=False) + "\n"

    return StreamingResponse(flux(), media_type="application/x-ndjson", headers={"Cache-Control": "no-store"})


@app.post("/api/slide/rewrite", response_model=Slide)
def reformuler_slide(demande: SlideRewriteRequest) -> Slide:
    """Régénère une seule slide selon une consigne libre, avec le modèle d'IA choisi (voir _choix_ia)."""
    return _appeler_ia_reformulation_slide(demande)


def _enrichir_graphique_slide(donnees: dict[str, Any]) -> None:
    """Calcule les géométries SVG/CSS pures pour scale_bars, donut_metric et sparkline_trend. Sans données, rien
    n'est calculé et le gabarit affiche un emplacement vide : jamais de valeurs d'exemple dans un deck."""
    layout = donnees.get("layout")
    items = donnees.get("chart_data") or []

    if layout == "scale_bars":
        source = items
        max_val = max((abs(float(it.get("value", 0))) for it in source), default=1.0) or 1.0
        rows = []
        for idx, it in enumerate(source[:6]):
            val = float(it.get("value", 0))
            pct = max(4.0, min(100.0, (abs(val) / max_val) * 100.0))
            rows.append(
                {
                    "label": it.get("label") or f"Élément {idx + 1}",
                    "value": val,
                    "display_value": it.get("display_value") or f"{val:g}",
                    "highlight": bool(it.get("highlight")),
                    "explanation": it.get("explanation") or "",
                    "width_pct": round(pct, 2),
                    "delay_s": round(0.10 + idx * 0.12, 2),
                }
            )
        donnees["scale_bars_rows"] = rows

    elif layout == "donut_metric":
        pct = donnees.get("target_percent")
        if pct is None:
            pct = qualite.pourcentage_du_stat(donnees.get("stat"))
        if pct is None:
            donnees["donut_geom"] = None
            return
        pct = max(0.0, min(100.0, float(pct)))
        rayon = 124.0
        circonference = 2.0 * math.pi * rayon
        offset = circonference * (1.0 - pct / 100.0)
        stat_affiche = donnees.get("stat") or (f"{int(pct)} %" if pct.is_integer() else f"{pct:.1f} %".replace(".", ","))
        donnees["donut_geom"] = {
            "percent": round(pct, 2),
            "display_stat": stat_affiche,
            "radius": rayon,
            "circumference": round(circonference, 2),
            "offset": round(offset, 2),
        }

    elif layout == "sparkline_trend":
        if len(items) < 2:
            donnees["sparkline_geom"] = None
            return
        source = items[:8]
        w, h = 1040.0, 310.0
        pad_l, pad_r, pad_t, pad_b = 58.0, 58.0, 52.0, 42.0
        vals = [float(it.get("value", 0)) for it in source]
        v_min = min(vals)
        v_max = max(vals)
        span = (v_max - v_min) if (v_max - v_min) > 1e-6 else (abs(v_max) or 1.0)
        # Ajoute une petite respiration basse pour une courbe élégante
        floor_v = v_min - span * 0.12
        ceil_v = v_max + span * 0.08
        range_v = max(1e-6, ceil_v - floor_v)

        points = []
        n = len(source)
        for idx, it in enumerate(source):
            val = float(it.get("value", 0))
            x = pad_l + (idx / max(1, n - 1)) * (w - pad_l - pad_r)
            y = pad_t + (1.0 - (val - floor_v) / range_v) * (h - pad_t - pad_b)
            points.append(
                {
                    "x": round(x, 1),
                    "y": round(y, 1),
                    "label": it.get("label") or f"P{idx + 1}",
                    "display_value": it.get("display_value") or f"{val:g}",
                    "highlight": bool(it.get("highlight")) or (idx == n - 1 and not any(bool(s.get("highlight")) for s in source)),
                    "explanation": it.get("explanation") or "",
                    "delay_s": round(0.25 + idx * 0.12, 2),
                }
            )

        # Courbe lissée (Catmull-Rom / cubic Bezier doux) + longueur approximative
        cmd = [f"M {points[0]['x']} {points[0]['y']}"]
        path_len = 0.0
        for i in range(1, n):
            p0 = points[i - 1]
            p1 = points[i]
            cx = round((p0["x"] + p1["x"]) / 2.0, 1)
            cmd.append(f"C {cx} {p0['y']}, {cx} {p1['y']}, {p1['x']} {p1['y']}")
            path_len += math.hypot(p1["x"] - p0["x"], p1["y"] - p0["y"]) * 1.15

        path_d = " ".join(cmd)
        base_y = round(h - pad_b + 8.0, 1)
        area_d = f"{path_d} L {points[-1]['x']} {base_y} L {points[0]['x']} {base_y} Z"
        donnees["sparkline_geom"] = {
            "width": int(w),
            "height": int(h),
            "base_y": base_y,
            "path_d": path_d,
            "area_d": area_d,
            "path_len": int(math.ceil(path_len + 40)),
            "points": points,
        }


CELLULES_OUI = {"oui", "yes", "✓", "✔"}
CELLULES_NON = {"non", "no", "✗", "✕"}


def _geometrie_comparaisons(donnees: dict[str, Any]) -> None:
    """Géométries des graphiques de comparaison (column_chart, versus, stacked_share, comparison_table). Comme
    pour les autres graphiques, sans données suffisantes rien n'est calculé et le gabarit affiche un emplacement."""
    layout = donnees.get("layout")
    items = donnees.get("chart_data") or []

    if layout == "column_chart":
        source = items[:8]
        if len(source) < 2:
            donnees["columns_geom"] = None
            return
        double = all(it.get("compare_value") is not None for it in source)
        valeurs = [abs(float(it.get("value") or 0)) for it in source]
        if double:
            valeurs += [abs(float(it.get("compare_value") or 0)) for it in source]
        max_val = max(valeurs, default=1.0) or 1.0

        def hauteur(val: float) -> float:
            return round(max(2.0, min(100.0, abs(val) / max_val * 100.0)), 2)

        groupes = []
        for idx, it in enumerate(source):
            barres = []
            if double:
                barres.append(
                    {
                        "display_value": it.get("compare_display_value") or _texte_nombre(float(it["compare_value"])),
                        "height_pct": hauteur(float(it["compare_value"])),
                        "serie": 0,
                    }
                )
            barres.append(
                {
                    "display_value": it.get("display_value") or _texte_nombre(float(it.get("value") or 0)),
                    "height_pct": hauteur(float(it.get("value") or 0)),
                    "serie": 1,
                }
            )
            groupes.append(
                {
                    "label": it.get("label") or "",
                    "highlight": bool(it.get("highlight")),
                    "bars": barres,
                    "explanation": it.get("explanation") or "",
                    "delay_s": round(0.12 + idx * 0.1, 2),
                }
            )
        series = [str(n) for n in (donnees.get("series_labels") or []) if str(n).strip()]
        legende: list[dict[str, Any]] = []
        if double and len(series) >= 2:
            # value = série principale (mise en avant), compare_value = série de référence, affichée en premier.
            legende = [{"label": series[1], "serie": 0}, {"label": series[0], "serie": 1}]
        donnees["columns_geom"] = {"groups": groupes, "double": double, "legend": legende}

    elif layout == "versus":
        if len(items) != 2:
            donnees["versus_geom"] = None
            return
        max_val = max(abs(float(it.get("value") or 0)) for it in items) or 1.0
        fort = next((i for i, it in enumerate(items) if it.get("highlight")), None)
        if fort is None:
            fort = 0 if abs(float(items[0].get("value") or 0)) >= abs(float(items[1].get("value") or 0)) else 1
        donnees["versus_geom"] = {
            "sides": [
                {
                    "label": it.get("label") or "",
                    "display_value": it.get("display_value") or _texte_nombre(float(it.get("value") or 0)),
                    "width_pct": round(max(4.0, abs(float(it.get("value") or 0)) / max_val * 100.0), 2),
                    "highlight": idx == fort,
                    "explanation": it.get("explanation") or "",
                }
                for idx, it in enumerate(items)
            ]
        }

    elif layout == "stacked_share":
        parts = [it for it in items[:6] if float(it.get("value") or 0) > 0]
        total = sum(float(it.get("value") or 0) for it in parts)
        if len(parts) < 2 or total <= 0:
            donnees["share_geom"] = None
            return
        segments = []
        for idx, it in enumerate(parts):
            part = float(it.get("value") or 0) / total * 100.0
            segments.append(
                {
                    "label": it.get("label") or "",
                    "display_value": it.get("display_value") or _texte_nombre(float(it.get("value") or 0)),
                    "share_pct": round(part, 2),
                    "highlight": bool(it.get("highlight")),
                    "tone": idx,
                    "explanation": it.get("explanation") or "",
                    "delay_s": round(0.1 + idx * 0.12, 2),
                }
            )
        donnees["share_geom"] = {"segments": segments}

    elif layout == "comparison_table":
        table = donnees.get("table_data") or {}
        colonnes = list(table.get("columns") or [])
        lignes = list(table.get("rows") or [])
        if len(colonnes) < 3 or len(lignes) < 2:
            donnees["table_geom"] = None
            return

        explications = table.get("explanations") or []

        def cellule(i: int, j: int, texte: str) -> dict[str, str]:
            repli = texte.strip().lower()
            genre = "yes" if repli in CELLULES_OUI else "no" if repli in CELLULES_NON else "text"
            return {"kind": genre, "text": texte, "explanation": explications[i][j] if explications else ""}

        donnees["table_geom"] = {
            "columns": colonnes,
            "rows": [
                {"label": ligne[0], "cells": [cellule(i, j, c) for j, c in enumerate(ligne) if j]}
                for i, ligne in enumerate(lignes)
            ],
            "highlight": table.get("highlight_column"),
            "options": len(colonnes) - 1,
        }


def _preparer_slides_rendu(demande: RenderRequest) -> tuple[list[dict[str, Any]], int, int]:
    """Prépare les slides (principales d'abord, puis annexes Q&A), injecte les images et calcule le timing."""
    brutes: list[dict[str, Any]] = []
    for idx, slide in enumerate(demande.slides):
        donnees = slide.model_dump()
        image_cle = demande.images.get(str(idx))
        if not donnees.get("image_data") and image_cle:
            if not image_cle.startswith("data:image/"):
                raise HTTPException(
                    status_code=422,
                    detail=f"L'image de la slide {idx + 1} doit être une Data URL Base64 valide (data:image/...).",
                )
            donnees["image_data"] = image_cle
        brutes.append(donnees)

    principales = [d for d in brutes if not d.get("is_appendix")]
    annexes = [d for d in brutes if d.get("is_appendix")]
    if not principales:
        for d in annexes:
            d["is_appendix"] = False
        principales, annexes = annexes, []
    ordonnees = principales + annexes

    slides_preparees: list[dict[str, Any]] = []
    total_secondes_principales = 0
    nb_principales = 0
    cumul = 0
    for donnees in ordonnees:
        est_sec = _estimer_secondes_slide(donnees.get("speaker_notes", ""), donnees.get("headline", ""))
        donnees["estimated_seconds"] = est_sec
        donnees["estimated_label"] = _formater_duree_fr(est_sec)
        if not donnees.get("is_appendix"):
            nb_principales += 1
            total_secondes_principales += est_sec
            cumul += est_sec
            donnees["cumulative_seconds"] = cumul
            donnees["cumulative_label"] = _formater_duree_fr(cumul)
        else:
            donnees["cumulative_seconds"] = total_secondes_principales
            donnees["cumulative_label"] = "Annexe Q&A"
        _enrichir_graphique_slide(donnees)
        _geometrie_comparaisons(donnees)
        donnees["recommandations"] = recommandations.lignes(donnees)
        donnees["graphique"] = graphiques.geometrie(donnees)
        slides_preparees.append(donnees)
    return slides_preparees, nb_principales, total_secondes_principales


def _dossier_donnees() -> Path:
    """Dossier où l'app garde l'historique et les thèmes.

    L'exe se décompresse dans un dossier temporaire effacé à sa fermeture : il écrit donc dans le dossier de
    l'utilisateur (Windows : %APPDATA%\\SlideForge ; Mac : ~/Library/Application Support/SlideForge ; ailleurs :
    ~/.local/share/SlideForge). En développement, rien ne change : backend/data (ignoré par git).
    """
    surcharge = os.environ.get("SLIDEFORGE_DATA_DIR", "").strip()
    if surcharge:
        return Path(surcharge)
    if not getattr(sys, "frozen", False):
        return Path(__file__).resolve().parent / "data"
    if sys.platform.startswith("win"):
        base = Path(os.environ.get("APPDATA") or Path.home() / "AppData" / "Roaming")
    elif sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    else:
        base = Path(os.environ.get("XDG_DATA_HOME") or Path.home() / ".local" / "share")
    return base / APP_NAME


def _fichier_themes_personnalises() -> Path:
    surcharge = os.environ.get("SLIDEFORGE_THEMES_FILE", "").strip()
    if surcharge:
        return Path(surcharge)
    return _dossier_donnees() / "custom_themes.json"


def _generer_slug_theme(nom: str, existants: set[str]) -> str:
    ascii_nom = unicodedata.normalize("NFKD", nom).encode("ascii", "ignore").decode("ascii")
    base = re.sub(r"[^a-z0-9]+", "-", ascii_nom.lower()).strip("-")[:48] or "theme"
    candidat = base
    compteur = 2
    while candidat in existants:
        candidat = f"{base}-{compteur}"
        compteur += 1
    return candidat


def _contraste_sur_accent(hex_color: str) -> str:
    """Retourne une couleur de texte WCAG AA (#08111E ou #FFFFFF) selon la luminance de l'accent."""
    try:
        r = int(hex_color[1:3], 16) / 255.0
        g = int(hex_color[3:5], 16) / 255.0
        b = int(hex_color[5:7], 16) / 255.0
        def _lin(c: float) -> float:
            return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        lum = 0.2126 * _lin(r) + 0.7152 * _lin(g) + 0.0722 * _lin(b)
        return "#08111E" if lum > 0.36 else "#FFFFFF"
    except Exception:
        return "#FFFFFF"


def _charger_themes() -> list[CustomTheme]:
    fichier = _fichier_themes_personnalises()
    if not fichier.exists():
        fichier.parent.mkdir(parents=True, exist_ok=True)
        fichier.write_text("[]", encoding="utf-8")
        return []
    try:
        brut = json.loads(fichier.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if not isinstance(brut, list):
        return []
    themes: list[CustomTheme] = []
    for item in brut:
        if isinstance(item, dict):
            try:
                themes.append(CustomTheme.model_validate(item))
            except ValidationError:
                continue
    return themes


def _sauvegarder_themes(themes: list[CustomTheme]) -> None:
    fichier = _fichier_themes_personnalises()
    fichier.parent.mkdir(parents=True, exist_ok=True)
    contenu = json.dumps([t.model_dump() for t in themes], ensure_ascii=False, indent=2)
    fd, chemin_tmp = tempfile.mkstemp(dir=str(fichier.parent), prefix=".themes-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(contenu)
        os.replace(chemin_tmp, fichier)
    finally:
        if os.path.exists(chemin_tmp):
            try:
                os.unlink(chemin_tmp)
            except OSError:
                pass


def _resoudre_custom_theme(demande: RenderRequest) -> dict[str, Any] | None:
    theme_obj: CustomTheme | None = demande.custom_theme
    if theme_obj is None and demande.custom_theme_id:
        cible = demande.custom_theme_id.strip()
        if cible:
            for item in _charger_themes():
                if item.id == cible:
                    theme_obj = item
                    break
            if theme_obj is None:
                raise HTTPException(status_code=404, detail=f"Thème personnalisé introuvable : {cible}")
    if theme_obj is None:
        return None
    donnees = theme_obj.model_dump()
    donnees["on_accent"] = _contraste_sur_accent(theme_obj.accent)
    return donnees


@app.get("/api/themes", response_model=list[CustomTheme])
def lister_themes() -> list[CustomTheme]:
    """Liste les thèmes personnalisés enregistrés localement."""
    return _charger_themes()


@app.post("/api/themes", response_model=CustomTheme)
def enregistrer_theme(theme: CustomTheme) -> CustomTheme:
    """Crée ou met à jour un thème personnalisé et le sauvegarde dans backend/data/custom_themes.json."""
    themes = _charger_themes()
    existants = {t.id for t in themes}
    if not theme.id:
        nouveau_id = _generer_slug_theme(theme.name, existants)
        theme = theme.model_copy(update={"id": nouveau_id})
        themes.append(theme)
    else:
        remplace = False
        for i, item in enumerate(themes):
            if item.id == theme.id:
                themes[i] = theme
                remplace = True
                break
        if not remplace:
            themes.append(theme)
    _sauvegarder_themes(themes)
    return theme


@app.delete("/api/themes/{theme_id}")
def supprimer_theme(theme_id: str) -> dict[str, Any]:
    """Supprime un thème personnalisé enregistré."""
    themes = _charger_themes()
    restants = [t for t in themes if t.id != theme_id]
    if len(restants) == len(themes):
        raise HTTPException(status_code=404, detail="Thème personnalisé introuvable.")
    _sauvegarder_themes(restants)
    return {"deleted": True, "id": theme_id}


def _fichier_historique() -> Path:
    surcharge = os.environ.get("SLIDEFORGE_HISTORY_FILE", "").strip()
    if surcharge:
        return Path(surcharge)
    return _dossier_donnees() / "history.json"


def _maintenant_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _charger_historique() -> list[HistoryEntry]:
    fichier = _fichier_historique()
    if not fichier.exists():
        fichier.parent.mkdir(parents=True, exist_ok=True)
        fichier.write_text("[]", encoding="utf-8")
        return []
    try:
        brut = json.loads(fichier.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return []
    if not isinstance(brut, list):
        return []
    entrees: list[HistoryEntry] = []
    for item in brut:
        if isinstance(item, dict):
            try:
                entrees.append(HistoryEntry.model_validate(item))
            except ValidationError:
                continue
    entrees.sort(key=lambda e: e.updated_at or e.created_at, reverse=True)
    return entrees


def _sauvegarder_historique(entrees: list[HistoryEntry]) -> None:
    fichier = _fichier_historique()
    fichier.parent.mkdir(parents=True, exist_ok=True)
    triees = sorted(entrees, key=lambda e: e.updated_at or e.created_at, reverse=True)[:100]
    contenu = json.dumps([e.model_dump() for e in triees], ensure_ascii=False, indent=2)
    fd, chemin_tmp = tempfile.mkstemp(dir=str(fichier.parent), prefix=".history-", suffix=".tmp")
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            handle.write(contenu)
        os.replace(chemin_tmp, fichier)
    finally:
        if os.path.exists(chemin_tmp):
            try:
                os.unlink(chemin_tmp)
            except OSError:
                pass


def _resumer_entree_historique(entree: HistoryEntry) -> HistorySummary:
    principales = [s for s in entree.slides if not s.is_appendix]
    annexes = [s for s in entree.slides if s.is_appendix]
    apercu = principales[0] if principales else entree.slides[0]
    return HistorySummary(
        id=entree.id,
        title=entree.title or "Présentation SlideForge",
        subtitle=entree.subtitle,
        created_at=entree.created_at,
        updated_at=entree.updated_at,
        slide_count=len(principales) or len(entree.slides),
        appendix_count=len(annexes),
        style=entree.style,
        custom_accent=entree.custom_accent,
        custom_theme_name=entree.custom_theme.name if entree.custom_theme else None,
        custom_theme=entree.custom_theme,
        footer_text=entree.footer_text,
        footer_image=entree.footer_image,
        duration_minutes=entree.duration_minutes,
        audience_preset=entree.audience_preset,
        language=entree.language,
        preview_slide=apercu,
    )


@app.get("/api/history", response_model=list[HistorySummary])
def lister_historique() -> list[HistorySummary]:
    """Liste les présentations enregistrées dans l'historique local (les plus récentes en premier)."""
    return [_resumer_entree_historique(e) for e in _charger_historique()]


@app.get("/api/history/{entry_id}", response_model=HistoryEntry)
def lire_entree_historique(entry_id: str) -> HistoryEntry:
    """Récupère une présentation complète depuis l'historique local pour la rouvrir dans l'atelier."""
    for entree in _charger_historique():
        if entree.id == entry_id:
            return entree
    raise HTTPException(status_code=404, detail="Présentation introuvable dans l'historique.")


@app.post("/api/history", response_model=HistorySummary)
def enregistrer_historique(entree: HistoryEntry) -> HistorySummary:
    """Crée ou met à jour une présentation dans l'historique local (history.json, voir _dossier_donnees)."""
    entrees = _charger_historique()
    maintenant = _maintenant_iso()

    if entree.id:
        for i, existante in enumerate(entrees):
            if existante.id == entree.id:
                mise_a_jour = entree.model_copy(
                    update={
                        "title": entree.title or "Présentation SlideForge",
                        "created_at": existante.created_at or maintenant,
                        "updated_at": maintenant,
                    }
                )
                entrees[i] = mise_a_jour
                _sauvegarder_historique(entrees)
                return _resumer_entree_historique(mise_a_jour)

    nouveau_id = entree.id or f"{_slug_fichier(entree.title)[:36]}-{uuid.uuid4().hex[:8]}"
    creee = entree.model_copy(
        update={
            "id": nouveau_id,
            "title": entree.title or "Présentation SlideForge",
            "created_at": entree.created_at or maintenant,
            "updated_at": maintenant,
        }
    )
    entrees.insert(0, creee)
    _sauvegarder_historique(entrees)
    return _resumer_entree_historique(creee)


@app.delete("/api/history/{entry_id}")
def supprimer_entree_historique(entry_id: str) -> dict[str, Any]:
    """Supprime définitivement une présentation de l'historique local."""
    entrees = _charger_historique()
    restantes = [e for e in entrees if e.id != entry_id]
    if len(restantes) == len(entrees):
        raise HTTPException(status_code=404, detail="Présentation introuvable dans l'historique.")
    _sauvegarder_historique(restantes)
    return {"deleted": True, "id": entry_id}


@app.post("/api/render", response_class=HTMLResponse)
def render_deck(demande: RenderRequest) -> HTMLResponse:
    """Injecte le storyboard JSON et les images Base64 dans backend/templates/deck.html via Jinja2."""
    dossier = _dossier_templates()
    if not (dossier / "deck.html").is_file():
        raise HTTPException(status_code=500, detail="Le gabarit backend/templates/deck.html est introuvable.")

    custom_theme_ctx = _resoudre_custom_theme(demande)
    slides_preparees, nb_principales, total_secondes = _preparer_slides_rendu(demande)

    env = Environment(
        loader=FileSystemLoader(str(dossier)),
        autoescape=select_autoescape(["html", "xml"]),
    )
    gabarit = env.get_template("deck.html")
    polices_theme = (
        [custom_theme_ctx.get("font_heading", ""), custom_theme_ctx.get("font_body", "")] if custom_theme_ctx else []
    )
    css_polices = polices.css_polices(polices.familles_utiles(demande.style, slides_preparees, polices_theme))
    html = gabarit.render(
        fonts_css=css_polices,
        title=demande.title or "Présentation SlideForge",
        subtitle=demande.subtitle or "",
        slides=slides_preparees,
        style=demande.style,
        transition=demande.transition,
        progressive_reveal=demande.progressive_reveal,
        custom_accent=demande.custom_accent,
        custom_theme=custom_theme_ctx,
        footer_text=demande.footer_text,
        footer_image=demande.footer_image or (custom_theme_ctx or {}).get("logo_data_url"),
        duration_minutes=demande.duration_minutes,
        main_count=nb_principales or len(slides_preparees),
        total_estimated_seconds=total_secondes,
        total_estimated_label=_formater_duree_fr(total_secondes),
        lang=demande.language,
        # De quoi rouvrir la page exportée dans l'app (les slides sont déjà dans la page) ; jamais le document source.
        project={
            "title": demande.title,
            "subtitle": demande.subtitle,
            "custom_accent": demande.custom_accent,
            "custom_theme": {k: v for k, v in custom_theme_ctx.items() if k != "on_accent"} if custom_theme_ctx else None,
            "footer_text": demande.footer_text,
            "footer_image": demande.footer_image,
        },
    )

    nom_sortie = f"{_slug_fichier(demande.title)}.html"
    return HTMLResponse(
        content=html,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{nom_sortie}"'},
    )


@app.post("/api/render/memo", response_class=HTMLResponse)
def render_memo(demande: RenderRequest) -> HTMLResponse:
    """Génère une fiche de synthèse / mémo oral imprimable (miniatures 16:9 + notes présentateur + timing)."""
    dossier = _dossier_templates()
    if not (dossier / "memo.html").is_file():
        raise HTTPException(status_code=500, detail="Le gabarit backend/templates/memo.html est introuvable.")

    custom_theme_ctx = _resoudre_custom_theme(demande)
    slides_preparees, nb_principales, total_secondes = _preparer_slides_rendu(demande)

    env = Environment(
        loader=FileSystemLoader(str(dossier)),
        autoescape=select_autoescape(["html", "xml"]),
    )
    gabarit = env.get_template("memo.html")
    html = gabarit.render(
        title=demande.title or "Présentation SlideForge",
        subtitle=demande.subtitle or "",
        slides=slides_preparees,
        style=demande.style,
        custom_accent=demande.custom_accent,
        custom_theme=custom_theme_ctx,
        duration_minutes=demande.duration_minutes,
        audience_label=demande.audience_label,
        main_count=nb_principales or len(slides_preparees),
        total_estimated_seconds=total_secondes,
        total_estimated_label=_formater_duree_fr(total_secondes),
        lang=demande.language,
    )

    nom_sortie = f"{_slug_fichier(demande.title)}-memo-oral.html"
    return HTMLResponse(
        content=html,
        media_type="text/html; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{nom_sortie}"'},
    )


# --- Interface compilée -------------------------------------------------------------------------------------

_INTERFACE = dossier_interface()
if (_INTERFACE / "index.html").is_file():
    if (_INTERFACE / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=_INTERFACE / "assets"), name="assets")

    @app.get("/{chemin:path}", include_in_schema=False)
    def interface(chemin: str) -> FileResponse:
        fichier = (_INTERFACE / chemin).resolve()
        if chemin and fichier.is_file() and _INTERFACE.resolve() in fichier.parents:
            return FileResponse(fichier)
        return FileResponse(_INTERFACE / "index.html")
