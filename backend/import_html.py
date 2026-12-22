"""Lit une présentation HTML faite ailleurs : son texte, slide par slide, et ses images intégrées.

La page n'est jamais exécutée et rien n'est téléchargé : seul ce qui est écrit dans le fichier est lu.
"""
from __future__ import annotations

import base64
import binascii
import io
import re
from dataclasses import dataclass
from typing import Iterator

from bs4 import BeautifulSoup, Tag
from markitdown import MarkItDown

# reveal.js, Marp, puis la classe habituelle et celle d'impress.js. De simples <section> : un article, pas des slides.
SELECTEURS_SLIDES = (".reveal .slides section", "svg[data-marpit-svg] section", ".slide", ".step")
BALISES_IGNOREES = ["script", "style", "noscript", "template", "iframe", "head", "button", "input", "select"]
IMAGES = re.compile(rb"data:image/(?:png|jpe?g|webp|gif|bmp);base64,([A-Za-z0-9+/=\s]+)", re.IGNORECASE)


@dataclass
class PageHtml:
    markdown: str
    nb_slides: int


def _trouver_slides(page: BeautifulSoup) -> list[Tag]:
    """Les slides de la page, sans celles qui en contiennent d'autres (groupes verticaux de reveal.js)."""
    for selecteur in SELECTEURS_SLIDES:
        trouvees = page.select(selecteur)
        ids = {id(s) for s in trouvees}
        groupes = {id(parent) for s in trouvees for parent in s.parents if id(parent) in ids}
        slides = [s for s in trouvees if id(s) not in groupes and s.get_text(strip=True)]
        if len(slides) >= 2:
            return slides
    return []


def _en_markdown(html: str) -> str:
    resultat = MarkItDown().convert_stream(io.BytesIO(html.encode("utf-8")), file_extension=".html")
    return (resultat.text_content or "").strip()


def lire(contenu: bytes) -> PageHtml:
    page = BeautifulSoup(contenu, "html.parser")
    titre = page.title.get_text(" ", strip=True) if page.title else ""
    for balise in page.find_all(BALISES_IGNOREES):
        balise.decompose()
    for svg in page.find_all("svg"):
        if svg.find("foreignobject"):
            continue  # Marp : chaque slide est du HTML placé dans un SVG
        # Un graphique : ses libellés et ses chiffres restent, le dessin non
        svg.replace_with(" ".join(t.get_text(" ", strip=True) for t in svg.find_all("text")))
    for image in page.find_all("img"):
        image.replace_with(str(image.get("alt") or ""))
    for notes in page.select("aside.notes, .speaker-notes"):
        notes.insert(0, "Notes de l'orateur : ")

    slides = _trouver_slides(page)
    if slides:
        blocs = [f"## Slide {i}\n\n{_en_markdown(str(s))}" for i, s in enumerate(slides, start=1)]
        corps = "\n\n---\n\n".join(blocs)
    else:
        corps = _en_markdown(str(page)) if page.get_text(strip=True) else ""
    if corps and titre:
        corps = f"# {titre}\n\n{corps}"
    return PageHtml(markdown=corps, nb_slides=len(slides))


def images_integrees(contenu: bytes) -> Iterator[bytes]:
    """Images écrites dans la page (balises et styles), chacune une seule fois."""
    vues: set[bytes] = set()
    for trouvee in IMAGES.finditer(contenu):
        try:
            brut = base64.b64decode(re.sub(rb"\s+", b"", trouvee.group(1)))
        except (binascii.Error, ValueError):
            continue
        if brut not in vues:
            vues.add(brut)
            yield brut
