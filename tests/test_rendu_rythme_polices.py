"""Rythme sombre / clair par actes, polices intégrées et réduction du texte trop long dans le deck exporté."""
import sys
from pathlib import Path

from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402
import polices  # noqa: E402

client = TestClient(backend_main.app)


def _board(slides):
    return backend_main.Storyboard.model_validate({"title": "T", "slides": slides})


def _themes(slides):
    return [s.theme for s in backend_main._normaliser_storyboard(_board(slides)).slides]


def test_theme_change_a_chaque_acte_et_reste_stable_dedans():
    actes = ["situation", "situation", "tension", "tension", "tension", "resolution", "resolution", "conclusion"]
    layouts = ["hero_title", "contrast", "takeaway", "contrast", "takeaway", "contrast", "takeaway", "contrast"]
    slides = [
        {"layout": l, "theme": "light", "act": a, "headline": f"Idée {i}", "body_items": ["A : x", "B : y"]}
        for i, (a, l) in enumerate(zip(actes, layouts))
    ]
    slides.append({"layout": "takeaway", "theme": "dark", "headline": "Annexe", "is_appendix": True})
    assert _themes(slides) == ["dark", "dark", "light", "light", "light", "dark", "dark", "light", "light"]


def test_longue_serie_du_meme_theme_cassee():
    slides = [
        {"layout": l, "theme": "dark", "headline": f"Idée {i}", "body_items": ["A : x", "B : y"]}
        for i, l in enumerate(["hero_title", "contrast", "takeaway", "contrast", "takeaway"])
    ]
    assert _themes(slides) == ["dark", "dark", "dark", "light", "dark"]


def test_acte_inconnu_ignore():
    slide = backend_main.Slide.model_validate({"layout": "takeaway", "headline": "x", "act": "Prologue"})
    assert slide.act == ""


def test_polices_integrees_selon_le_style_et_les_citations():
    assert polices.familles_utiles("midnight", [{"layout": "big_stat"}]) == ["Inter", "Roboto Mono"]
    assert "Source Serif 4" in polices.familles_utiles("midnight", [{"layout": "quote"}])
    assert polices.familles_utiles("cyber", []) == ["Inter", "Roboto Mono", "Space Grotesk"]
    assert "Space Grotesk" in polices.familles_utiles("midnight", [], ['"Space Grotesk", sans-serif'])

    slides = [{"layout": "quote", "theme": "dark", "headline": "Une citation", "body_items": ["Auteur"]}]
    html = client.post("/api/render", json={"title": "Polices", "style": "editorial", "slides": slides}).text
    assert html.count("@font-face") == 4  # Inter, Roboto Mono, Source Serif 4 droit et italique
    assert "font-family:'Source Serif 4';font-style:italic" in html
    assert "data:font/woff2;base64," in html
    assert "fonts.googleapis" not in html


def test_deck_reduit_le_texte_trop_long():
    html = client.post(
        "/api/render", json={"title": "Fit", "slides": [{"layout": "takeaway", "theme": "dark", "headline": "x"}]}
    ).text
    assert "function ajusterTexteSlide" in html
    assert "ajusterTousLesTextes();" in html
    assert ".slide.is-measuring" in html


def test_deck_garde_le_texte_dans_les_blocs():
    """Contenu centré qui déborde des deux côtés, chiffre plus large que la jauge, libellés de schéma longs :
    le texte est réduit ou coupé en lignes, jamais tronqué ni sorti de son bloc."""
    html = client.post(
        "/api/render",
        json={
            "title": "Fit",
            "slides": [
                {
                    "layout": "split_visual",
                    "theme": "dark",
                    "headline": "Un schéma aux libellés longs",
                    "diagram_code": "flowchart LR\n  A[Collecte des données terrain] --> B[Décision d'approvisionnement]",
                },
                {"layout": "donut_metric", "theme": "light", "headline": "Jauge", "stat": "78,54 %", "target_percent": 78.54},
            ],
        },
    ).text
    assert "function horsZoneSure" in html and "|| horsZoneSure(node)" in html
    assert "function ajusterChiffreJauge" in html
    assert "function texteSvgAjuste" in html
    assert ".slice(0, 14)" not in html and ".slice(0, 15)" not in html and ".slice(0, 32)" not in html


def test_theme_dominant_ponctue_par_les_slides_fortes():
    layouts = ["hero_title", "contrast", "big_stat", "takeaway", "quote", "contrast", "takeaway"]
    slides = [
        {"layout": l, "theme": "light", "act": "tension", "headline": f"Idée {i}", "stat": "42 %",
         "body_items": ["A : x", "B : y"]}
        for i, l in enumerate(layouts)
    ]
    slides.append({"layout": "takeaway", "theme": "light", "headline": "Annexe", "is_appendix": True})
    board = _board(slides)
    sombre = [s.theme for s in backend_main._normaliser_storyboard(board, "dark").slides]
    assert sombre == ["dark", "dark", "light", "dark", "light", "dark", "light", "dark"]
    clair = [s.theme for s in backend_main._normaliser_storyboard(board, "light").slides]
    assert clair == ["light", "light", "dark", "light", "dark", "light", "dark", "light"]


def test_storyboard_refuse_un_mode_de_theme_inconnu():
    r = client.post("/api/storyboard", json={"markdown": "# x", "theme_mode": "sepia"})
    assert r.status_code == 422


def test_deck_rejoue_l_apercu_sur_demande_et_garde_son_echelle():
    html = client.post(
        "/api/render", json={"title": "Aperçu", "slides": [{"layout": "takeaway", "theme": "dark", "headline": "x"}]}
    ).text
    assert 'e.data.type !== "slideforge-apercu"' in html
    assert "e.source !== window.parent" in html
    assert "body.is-apercu .hud" in html
    # La scène 16:9 ne doit pas être rétrécie par le flex dans une fenêtre étroite.
    assert "flex: none;\n      width: var(--stage-w);" in html


def test_chiffre_cle_en_degrade_pas_coupe_a_droite():
    """Le dégradé s'arrête au bord du bloc : sans marge intérieure, le dernier chiffre est rogné."""
    slides = [{"layout": "big_stat", "theme": "dark", "headline": "Clients", "stat": "2 000"}]
    html = client.post("/api/render", json={"title": "Chiffre", "slides": slides}).text
    regle = html.split(".stat-figure {", 1)[1].split("}", 1)[0]
    assert "letter-spacing: -0.05em" in regle
    assert "padding: 0.1em" in regle
def test_deck_s_ouvre_sur_la_slide_a_apercevoir():
    html = client.post(
        "/api/render", json={"title": "Aperçu", "slides": [{"layout": "takeaway", "theme": "dark", "headline": "x"}]}
    ).text
    # Nom donné à l'iframe par le studio (AtelierSlideForge.tsx)
    assert r"window.name.match(/^slideforge-slide-(\d+)$/)" in html
