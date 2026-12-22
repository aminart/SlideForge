"""Présentations HTML : page faite ailleurs lue comme un document, page exportée par SlideForge rouvrable."""
import base64
import io
import json
import re
import sys
from pathlib import Path

from fastapi.testclient import TestClient
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "backend"))

import main as backend_main  # noqa: E402

client = TestClient(backend_main.app)


def _png(couleur: tuple[int, int, int]) -> str:
    tampon = io.BytesIO()
    Image.new("RGB", (120, 90), couleur).save(tampon, format="PNG")
    return "data:image/png;base64," + base64.b64encode(tampon.getvalue()).decode("ascii")


def _extraire(html: str):
    return client.post("/api/extract", files={"file": ("deck.html", html.encode("utf-8"), "text/html")})


def test_presentation_reveal():
    html = f"""<!doctype html><html><head><title>Bilan 2026</title><style>.a{{background:url({_png((9, 9, 9))})}}</style></head>
    <body><div class="reveal"><div class="slides">
      <section><h1>Été réussi</h1><img src="{_png((200, 0, 0))}" alt="Équipe"></section>
      <section>
        <section><h2>Ventes</h2><ul><li>+12 % en France</li></ul><aside class="notes">Rester calme</aside></section>
        <section><svg><path d="M0 0"/><text>Lyon</text><text>48</text></svg><img src="https://example.com/x.png"></section>
      </section>
    </div></div><script>var secret = "code";</script></body></html>"""
    r = _extraire(html)
    assert r.status_code == 200, r.text
    data = r.json()
    texte = data["markdown"]
    assert data["source_slides"] == 3
    assert texte.startswith("# Bilan 2026")
    assert texte.index("Été réussi") < texte.index("+12 % en France") < texte.index("Lyon 48")
    assert "Notes de l'orateur : Rester calme" in texte
    assert "secret" not in texte and "base64" not in texte and "example.com" not in texte
    # L'image de la balise et celle du style ; l'image distante n'est pas téléchargée
    assert len(data["images"]) == 2


def test_presentation_marp():
    slide = '<svg data-marpit-svg="" viewBox="0 0 1280 720"><foreignObject width="1280" height="720"><section><h1>{}</h1></section></foreignObject></svg>'
    data = _extraire(f"<html><body>{slide.format('Un')}{slide.format('Deux')}</body></html>").json()
    assert data["source_slides"] == 2
    assert "Un" in data["markdown"] and "Deux" in data["markdown"]


def test_page_html_sans_slides_ni_texte():
    data = _extraire("<html><body><section><h1>Note</h1></section><section><p>Un simple article.</p></section></body></html>").json()
    assert data["source_slides"] == 0
    assert "Un simple article." in data["markdown"]

    r = _extraire('<html><head><title>App</title></head><body><div id="root"></div><script>x()</script></body></html>')
    assert r.status_code == 422
    assert "PDF" in r.json()["detail"]


def test_page_exportee_contient_de_quoi_la_rouvrir():
    slides = [
        {"layout": "hero_title", "theme": "dark", "headline": "Titre </script>", "image_data": _png((1, 2, 3))},
        {"layout": "column_chart", "theme": "light", "headline": "Ventes", "chart_data": [
            {"label": "2024", "value": 40, "display_value": "40"}, {"label": "2025", "value": 80, "display_value": "80"}]},
    ]
    demande = {"title": "Deck", "subtitle": "Comité", "slides": slides, "style": "emerald", "footer_text": "Interne",
               "custom_theme": {"id": "charte", "name": "Charte"}, "language": "en"}
    html = client.post("/api/render", json=demande).text

    def lire(ident: str):
        return json.loads(re.search(rf'<script id="{ident}" type="application/json">(.*?)</script>', html, re.S).group(1))

    config = lire("slideforge-config")
    assert (config["style"], config["lang"]) == ("emerald", "en")
    projet = config["project"]
    assert (projet["title"], projet["subtitle"], projet["footer_text"]) == ("Deck", "Comité", "Interne")
    assert backend_main.CustomTheme(**projet["custom_theme"]).id == "charte"

    # Les slides relues redonnent exactement la même page
    assert client.post("/api/render", json={**demande, "slides": lire("slideforge-data")}).text == html
