"""Tests fonctionnels des routes SlideForge (/api/extract, /api/storyboard, /api/render)."""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

from fastapi.testclient import TestClient

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE / "backend"))

import main as backend_main  # noqa: E402
import studiodock_ia  # noqa: E402

client = TestClient(backend_main.app)

PIXEL_PNG_BASE64 = (
    "data:image/png;base64,"
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)


def test_extract_markdown():
    contenu = b"# Strategie 2026\n\nNotre objectif est simple : reduire les delais de 40 %."
    r = client.post("/api/extract", files={"file": ("notes.md", contenu, "text/markdown")})
    assert r.status_code == 200
    data = r.json()
    assert data["filename"] == "notes.md"
    assert "Strategie 2026" in data["markdown"]
    assert data["words"] > 5


def test_extract_texte_lu_tel_quel():
    contenu = "\ufeffNotes de réunion\n\nLes délais baissent de 40 %.".encode("utf-8")
    for nom in ("notes.txt", "notes.markdown"):
        r = client.post("/api/extract", files={"file": (nom, contenu, "text/plain")})
        assert r.status_code == 200, r.text
        assert r.json()["markdown"].startswith("Notes de réunion")


def test_exe_embarque_le_modele_magika():
    """MarkItDown a besoin du modèle Magika : sans lui, l'exe répond « model dir not found at … » pour tout fichier."""
    spec = (Path(__file__).resolve().parent.parent / "app.spec").read_text(encoding="utf-8")
    assert 'collect_data_files("magika")' in spec


def test_extract_refuse_format_inconnu_et_vide():
    r_bad = client.post("/api/extract", files={"file": ("notes.exe", b"abc", "application/octet-stream")})
    assert r_bad.status_code == 400

    r_vide = client.post("/api/extract", files={"file": ("vide.md", b"", "text/markdown")})
    assert r_vide.status_code == 422


def test_storyboard_sans_ia_configuree(tmp_path, monkeypatch):
    monkeypatch.setenv("STUDIODOCK_IA", str(tmp_path))
    r = client.post("/api/storyboard", json={"markdown": "# Test\nContenu de presentation."})
    assert r.status_code == 503


def test_storyboard_avec_ia_et_normalisation(monkeypatch):
    connexion = studiodock_ia.Connexion(
        id="conn-1",
        name="TestIA",
        provider="openai",
        api_base="https://example.invalid/v1",
        api_key="cle-test-ne-jamais-exposer",
        ca_bundle="",
        models=("gpt-test",),
    )
    choix = studiodock_ia.Choix(connexion=connexion, model="gpt-test")
    monkeypatch.setattr(studiodock_ia, "pour_app", lambda app_id: choix)

    # Le modele renvoie volontairement 2 themes identiques et 2 layouts identiques consecutifs
    reponse_ia = {
        "title": "Cap Produit 2026",
        "subtitle": "Feuille de route",
        "slides": [
            {
                "layout": "hero_title",
                "theme": "dark",
                "kicker": "Vision",
                "headline": "Accélérer sans complexifier",
                "body_items": ["Comité 2026"],
                "stat": None,
                "image_query": None,
                "speaker_notes": "Bonjour à tous, voici notre cap.",
            },
            {
                "layout": "big_stat",
                "theme": "dark",  # sans actes : le thème choisi par l'IA est gardé
                "kicker": "Impact",
                "headline": "de temps gagné chaque semaine",
                "body_items": ["Mesure interne"],
                "stat": "42 %",
                "image_query": None,
                "speaker_notes": "Un chiffre mesuré sur six mois.",
            },
            {
                "layout": "big_stat",  # doublon consécutif -> doit changer
                "theme": "light",
                "kicker": "Méthode",
                "headline": "Trois leviers immédiats",
                "body_items": ["Clarté : moins de réunions", "Vitesse : cycles courts", "Qualité : tests auto"],
                "stat": None,
                "image_query": None,
                "speaker_notes": "Voici comment nous allons y parvenir.",
            },
        ],
    }

    class FakeResponse:
        status_code = 200

        def json(self):
            return {"choices": [{"message": {"content": json.dumps(reponse_ia)}}]}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            assert url == "https://example.invalid/v1/chat/completions"
            assert headers["Authorization"] == "Bearer cle-test-ne-jamais-exposer"
            assert json["model"] == "gpt-test"
            return FakeResponse()

    monkeypatch.setattr(backend_main.httpx, "Client", FakeClient)

    r = client.post("/api/storyboard", json={"markdown": "# Vision\nGagner 42% de temps.", "slide_count": 3})
    assert r.status_code == 200
    board = r.json()
    assert board["title"] == "Cap Produit 2026"
    slides = board["slides"]
    assert len(slides) == 3
    # Plus d'alternance forcée : sans actes, les thèmes de l'IA restent ; pas de doublon de layout
    assert [s["theme"] for s in slides] == ["dark", "dark", "light"]
    assert slides[1]["layout"] != slides[2]["layout"]


def test_render_tous_les_layouts_et_base64():
    slides = [
        {"layout": "hero_title", "theme": "dark", "kicker": "2026", "headline": "Titre <script>alert(1)</script>", "body_items": ["Sous-titre"], "speaker_notes": "Intro orale."},
        {"layout": "big_stat", "theme": "light", "kicker": "Chiffre", "headline": "Adoption rapide", "stat": "89 %", "body_items": ["Sondage Q4"], "speaker_notes": "Commentaire stat."},
        {"layout": "contrast", "theme": "dark", "kicker": "Virage", "headline": "Changer d'approche", "body_items": ["Avant : Slides denses", "Après : Messages chocs"], "speaker_notes": "Contraste."},
        {"layout": "three_pillars", "theme": "light", "kicker": "Piliers", "headline": "Nos 3 forces", "body_items": ["Un : Simple", "Deux : Rapide", "Trois : Fiable"], "speaker_notes": "Trois piliers."},
        {"layout": "split_visual", "theme": "dark", "kicker": "Produit", "headline": "Interface claire", "body_items": ["Moins de bruit"], "image_query": "Studio lumineux", "image_data": PIXEL_PNG_BASE64, "speaker_notes": "Visuel split."},
        {"layout": "full_bleed_image", "theme": "light", "kicker": "Terrain", "headline": "Immersion totale", "body_items": ["Sur le terrain"], "image_query": "Scène conférence", "speaker_notes": "Plein écran."},
        {"layout": "timeline", "theme": "dark", "kicker": "Plan", "headline": "Feuille de route", "body_items": ["T1 : Cadrage", "T2 : Pilote", "T3 : Déploiement"], "speaker_notes": "Jalons."},
        {"layout": "quote", "theme": "light", "kicker": "Conviction", "headline": "La simplicité est la sophistication suprême.", "body_items": ["Léonard de Vinci"], "speaker_notes": "Citation."},
        {"layout": "takeaway", "theme": "dark", "kicker": "Action", "headline": "Passons à l'action dès lundi", "body_items": ["1 idée par slide", "Touche S à l'oral"], "speaker_notes": "Conclusion."},
    ]

    r = client.post(
        "/api/render",
        json={
            "title": "Deck Complet",
            "subtitle": "Démo",
            "slides": slides,
            "images": {"5": PIXEL_PNG_BASE64},
        },
    )
    assert r.status_code == 200
    assert "text/html" in r.headers["content-type"]
    assert "attachment;" in r.headers["content-disposition"]
    html = r.text

    for slide in slides:
        assert f'layout-{slide["layout"]}' in html
    assert 'data-theme="dark"' in html
    assert 'data-theme="light"' in html
    assert "presenter-overlay" in html
    assert "progress-fill" in html
    assert PIXEL_PNG_BASE64 in html
    # Vérifie l'échappement XSS par Jinja2
    assert "<script>alert(1)</script>" not in html
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in html


def test_render_refuse_image_data_invalide():
    r = client.post(
        "/api/render",
        json={
            "title": "Test",
            "slides": [
                {
                    "layout": "split_visual",
                    "theme": "dark",
                    "headline": "Test",
                    "image_data": "javascript:alert(1)",
                }
            ],
        },
    )
    assert r.status_code == 422


def test_render_themes_transitions_et_interactions():
    for style in ("midnight", "editorial", "emerald", "cyber", "monochrome", "corporate"):
        r = client.post(
            "/api/render",
            json={
                "title": f"Deck {style}",
                "style": style,
                "transition": "zoom",
                "progressive_reveal": True,
                "custom_accent": "#1A73E8" if style == "corporate" else None,
                "slides": [
                    {
                        "layout": "big_stat",
                        "theme": "dark",
                        "kicker": "Impact",
                        "headline": "Gain mesuré",
                        "stat": "84 %",
                        "body_items": ["Source interne"],
                    },
                    {
                        "layout": "three_pillars",
                        "theme": "light",
                        "kicker": "Méthode",
                        "headline": "Trois leviers",
                        "body_items": ["Un : Rapide", "Deux : Clair", "Trois : Impactant"],
                    },
                ],
            },
        )
        assert r.status_code == 200
        html = r.text
        assert f'data-deck-style="{style}"' in html
        assert 'data-transition="zoom"' in html
        assert "progressive-on" in html
        assert 'id="laserDot"' in html
        assert 'id="drawCanvas"' in html
        assert 'id="overviewOverlay"' in html
        assert 'id="blackoutOverlay"' in html
        assert "animateBigStat" in html
        assert "@page" in html
        assert "13.333in 7.5in" in html
        assert "--s-on-accent:" in html
        assert "prefers-reduced-motion" in html
        assert 'id="helpOverlay"' in html
        if style == "corporate":
            assert "--brand-accent: #1A73E8;" in html


def test_extract_images_depuis_docx():
    import io
    import zipfile
    from PIL import Image

    img_buf = io.BytesIO()
    Image.new("RGB", (120, 80), color=(15, 29, 150)).save(img_buf, format="PNG")

    docx_buf = io.BytesIO()
    with zipfile.ZipFile(docx_buf, "w") as zf:
        zf.writestr(
            "[Content_Types].xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
            '<Default Extension="xml" ContentType="application/xml"/>'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="png" ContentType="image/png"/>'
            '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            "</Types>",
        )
        zf.writestr(
            "_rels/.rels",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
            "</Relationships>",
        )
        zf.writestr(
            "word/document.xml",
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            "<w:body><w:p><w:r><w:t>Rapport trimestriel avec graphique embarqué.</w:t></w:r></w:p></w:body>"
            "</w:document>",
        )
        zf.writestr("word/media/chart1.png", img_buf.getvalue())

    r = client.post(
        "/api/extract",
        files={
            "file": (
                "rapport.docx",
                docx_buf.getvalue(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert r.status_code == 200
    data = r.json()
    assert "Rapport trimestriel" in data["markdown"]
    assert len(data["images"]) == 1
    assert data["images"][0]["name"] == "chart1.png"
    assert data["images"][0]["data_url"].startswith("data:image/")


def test_storyboard_audience_duree_et_reformulation_slide(monkeypatch):
    connexion = studiodock_ia.Connexion(
        id="conn-2",
        name="TestIA",
        provider="openai",
        api_base="https://example.invalid/v1",
        api_key="cle-test",
        ca_bundle="",
        models=("gpt-test",),
    )
    choix = studiodock_ia.Choix(connexion=connexion, model="gpt-test")
    monkeypatch.setattr(studiodock_ia, "pour_app", lambda app_id: choix)

    messages_captures: list[str] = []

    class FakeResponse:
        def __init__(self, payload: dict):
            self.status_code = 200
            self._payload = payload

        def json(self):
            return {"choices": [{"message": {"content": json.dumps(self._payload)}}]}

    class FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def post(self, url, headers=None, json=None):
            user_msg = json["messages"][1]["content"]
            messages_captures.append(user_msg)
            if "Consigne de reformulation" in user_msg:
                return FakeResponse(
                    {
                        "layout": "split_visual",
                        "theme": "dark",
                        "kicker": "Gain temps",
                        "headline": "Divisez vos délais par deux",
                        "body_items": ["-50 % sur le cycle", "Validation en 24 h"],
                        "stat": None,
                        "image_query": "Horloge minimaliste",
                        "speaker_notes": "Voici l'impact concret sur le temps de l'équipe.",
                    }
                )
            return FakeResponse(
                {
                    "title": "Synthèse Direction",
                    "subtitle": "5 min",
                    "slides": [
                        {
                            "layout": "hero_title",
                            "theme": "dark",
                            "kicker": "Comex",
                            "headline": "Décider vite",
                            "body_items": ["ROI Q2"],
                            "speaker_notes": "En 5 minutes, voici les 3 décisions.",
                        }
                    ],
                }
            )

    monkeypatch.setattr(backend_main.httpx, "Client", FakeClient)

    r_board = client.post(
        "/api/storyboard",
        json={
            "markdown": "# Projet\nROI estimé à 200 %.",
            "audience_preset": "direction",
            "duration_minutes": 5,
        },
    )
    assert r_board.status_code == 200
    assert "Audience DIRECTION" in messages_captures[0]
    assert "5 MIN (environ 6 slides" in messages_captures[0]

    r_rewrite = client.post(
        "/api/slide/rewrite",
        json={
            "instruction": "Mets l'accent sur le gain de temps",
            "deck_title": "Synthèse Direction",
            "audience_preset": "direction",
            "slide": {
                "layout": "split_visual",
                "theme": "dark",
                "kicker": "Produit",
                "headline": "Nouveau flux",
                "body_items": ["Plus simple"],
                "image_data": PIXEL_PNG_BASE64,
                "speaker_notes": "Ancienne note.",
            },
        },
    )
    assert r_rewrite.status_code == 200
    rewritten = r_rewrite.json()
    assert rewritten["headline"] == "Divisez vos délais par deux"
    # L'image Base64 de l'utilisateur est bien préservée
    assert rewritten["image_data"] == PIXEL_PNG_BASE64


def test_render_morph_mermaid_lightbox_annexes_et_memo_oral():
    slides = [
        {
            "layout": "big_stat",
            "theme": "dark",
            "kicker": "Impact",
            "headline": "Baisse des délais",
            "stat": "-62 %",
            "speaker_notes": "Ce chiffre de moins soixante-deux pour cent a été mesuré sur six mois en production.",
        },
        {
            "layout": "split_visual",
            "theme": "light",
            "kicker": "Impact",
            "headline": "Architecture vivante",
            "body_items": ["Flux automatisé", "Zéro ressaisie"],
            "diagram_code": "flowchart LR\n  A[Source] --> B[IA]\n  B --> C[Slides]",
            "speaker_notes": "Voici notre flux simplifié de la source jusqu'au deck final.",
        },
        {
            "layout": "split_visual",
            "theme": "dark",
            "kicker": "Détail",
            "headline": "Graphique SVG assaini",
            "body_items": ["Hérite du thème"],
            "svg_graphic": '<svg viewBox="0 0 100 50"><script>alert(1)</script><rect width="80" height="20" fill="currentColor" onclick="evil()"/></svg>',
            "is_appendix": True,
            "speaker_notes": "Slide d'annexe prévue pour les questions techniques en Q&A.",
        },
    ]

    r_deck = client.post(
        "/api/render",
        json={
            "title": "Keynote Avancée",
            "subtitle": "Comex",
            "style": "editorial",
            "transition": "morph",
            "duration_minutes": 15,
            "slides": slides,
        },
    )
    assert r_deck.status_code == 200
    html = r_deck.text
    assert 'data-transition="morph"' in html
    assert "runMorphTransition" in html
    assert "renderMermaidToSvg" in html
    assert 'id="lightboxOverlay"' in html
    assert 'id="paceCoach"' in html
    assert 'id="overviewAppendixGrid"' in html
    assert "Annexe Q&amp;A" in html
    assert "const duration = 800;" in html
    # Assainissement SVG
    assert "<script>alert(1)</script>" not in html
    assert "onclick=" not in html

    r_memo = client.post(
        "/api/render/memo",
        json={
            "title": "Keynote Avancée",
            "subtitle": "Comex",
            "style": "editorial",
            "duration_minutes": 15,
            "audience_label": "Audience : Direction",
            "slides": slides,
        },
    )
    assert r_memo.status_code == 200
    memo_html = r_memo.text
    assert "Mémo oral SlideForge" in memo_html
    assert "Keynote Avancée" in memo_html
    assert "Ce chiffre de moins soixante-deux pour cent" in memo_html
    assert "Slides d'annexe" in memo_html
    assert "Audience : Direction" in memo_html


def test_render_nouveaux_layouts_chiffres_animes():
    slides = [
        {
            "layout": "scale_bars",
            "theme": "dark",
            "kicker": "Comparaison",
            "headline": "Temps de traitement par approche",
            "chart_data": [
                {"label": "Manuel", "value": 120, "display_value": "120 min", "highlight": False},
                {"label": "Semi-auto", "value": 55, "display_value": "55 min", "highlight": False},
                {"label": "SlideForge", "value": 12, "display_value": "12 min", "highlight": True},
            ],
            "speaker_notes": "Comparaison directe des durées.",
        },
        {
            "layout": "donut_metric",
            "theme": "light",
            "kicker": "Adoption",
            "headline": "des équipes adoptent le format dès le premier mois",
            "target_percent": 82,
            "stat": "82 %",
            "body_items": ["Mesuré sur 45 présentations"],
            "speaker_notes": "Un taux d'adoption exceptionnel.",
        },
        {
            "layout": "sparkline_trend",
            "theme": "dark",
            "kicker": "Trajectoire",
            "headline": "Accélération continue sur 4 trimestres",
            "chart_data": [
                {"label": "T1", "value": 18, "display_value": "18 k€", "highlight": False},
                {"label": "T2", "value": 34, "display_value": "34 k€", "highlight": False},
                {"label": "T3", "value": 59, "display_value": "59 k€", "highlight": False},
                {"label": "T4", "value": 94, "display_value": "94 k€", "highlight": True},
            ],
            "speaker_notes": "La courbe progresse régulièrement chaque trimestre.",
        },
    ]

    r = client.post("/api/render", json={"title": "Data Deck", "slides": slides})
    assert r.status_code == 200
    html = r.text
    assert "layout-scale_bars" in html
    assert "scale-bar-fill" in html
    assert "--bar-delay:" in html
    assert "120 min" in html

    assert "layout-donut_metric" in html
    assert "donut-progress" in html
    assert "--ring-offset:" in html
    assert 'data-stat-target="82 %"' in html

    assert "layout-sparkline_trend" in html
    assert "spark-line" in html
    assert "--path-len:" in html
    assert "94 k€" in html
    assert "T4" in html


def test_render_custom_visual_svg_autonome_et_assainissement():
    svg_brut = (
        '<svg xmlns="http://www.w3.org/2000/svg">'
        '<script>alert("xss")</script>'
        '<image href="https://evil.example/tracker.png" width="10" height="10"/>'
        '<rect x="50" y="50" width="700" height="350" rx="20" fill="var(--accent)" onclick="bad()"/>'
        '<text x="400" y="230" text-anchor="middle" fill="currentColor">Matrice 2x2</text>'
        "</svg>"
    )
    r = client.post(
        "/api/render",
        json={
            "title": "Schéma Libre",
            "slides": [
                {
                    "layout": "custom_visual",
                    "theme": "dark",
                    "kicker": "Architecture",
                    "headline": "Matrice de décision",
                    "custom_svg": svg_brut,
                    "image_prompt": "Illustration isométrique épurée d'une matrice stratégique",
                    "speaker_notes": "Voici notre matrice de décision.",
                }
            ],
        },
    )
    assert r.status_code == 200
    html = r.text
    assert "layout-custom_visual" in html
    assert "custom-svg-wrap" in html
    assert 'viewBox="0 0 800 450"' in html
    assert "Matrice 2x2" in html
    assert "--accent: var(--s-accent);" in html
    assert "--muted: var(--s-ink-muted);" in html
    # Assainissement : aucun script, gestionnaire JS ou ressource externe
    assert "alert(" not in html
    assert "onclick=" not in html
    assert "https://evil.example" not in html


def test_render_trie_automatiquement_annexes_qa_a_la_fin():
    slides = [
        {"layout": "hero_title", "theme": "dark", "headline": "Intro", "is_appendix": False},
        {"layout": "split_visual", "theme": "light", "headline": "Annexe au milieu", "is_appendix": True},
        {"layout": "takeaway", "theme": "dark", "headline": "Conclusion", "is_appendix": False},
    ]
    r = client.post("/api/render", json={"title": "Tri Q&A", "slides": slides})
    assert r.status_code == 200
    html = r.text
    # Conclusion doit apparaître AVANT l'annexe dans le DOM généré
    assert html.index("Conclusion") < html.index("Annexe au milieu")
    assert '"main_count": 2' in html


def test_crud_themes_personnalises(monkeypatch, tmp_path):
    fichier_themes = tmp_path / "data" / "custom_themes.json"
    monkeypatch.setenv("SLIDEFORGE_THEMES_FILE", str(fichier_themes))

    # Liste initiale : crée le dossier et le fichier automatiquement
    r_list = client.get("/api/themes")
    assert r_list.status_code == 200
    assert r_list.json() == []
    assert fichier_themes.is_file()

    # Création sans id -> slug unique généré
    payload = {
        "name": "Charte Été",
        "bg_light": "#faf7f2",
        "bg_dark": "#14110f",
        "text_light": "#1e1a17",
        "text_dark": "#faf7f2",
        "muted": "#7a6f66",
        "accent": "#d95d39",
        "accent_2": "#f2a65a",
        "font_heading": '"Georgia", serif',
        "font_body": '"Inter", sans-serif',
        "card_radius": 12,
        "card_style": "brutalist",
        "bg_pattern": "grid",
        "logo_data_url": PIXEL_PNG_BASE64,
    }
    r_create = client.post("/api/themes", json=payload)
    assert r_create.status_code == 200
    cree = r_create.json()
    assert cree["id"] == "charte-ete"
    assert cree["accent"] == "#D95D39"
    assert cree["card_style"] == "brutalist"
    assert cree["bg_pattern"] == "grid"

    # Deuxième création avec le même nom sans id -> slug incrémenté
    r_create_2 = client.post("/api/themes", json=payload)
    assert r_create_2.status_code == 200
    assert r_create_2.json()["id"] == "charte-ete-2"

    # Mise à jour d'un thème existant par son id
    r_update = client.post("/api/themes", json={**cree, "card_radius": 20, "card_style": "shadow"})
    assert r_update.status_code == 200
    assert r_update.json()["card_radius"] == 20
    assert r_update.json()["card_style"] == "shadow"

    # Persistance JSON sur disque vérifiée via GET
    r_list_after = client.get("/api/themes")
    assert r_list_after.status_code == 200
    assert len(r_list_after.json()) == 2

    # Validation : couleur hex invalide & logo non Data URL refusés
    assert client.post("/api/themes", json={**payload, "accent": "bleu"}).status_code == 422
    assert client.post("/api/themes", json={**payload, "logo_data_url": "https://example.com/logo.png"}).status_code == 422

    # Suppression + 404 si absent
    r_del = client.delete("/api/themes/charte-ete-2")
    assert r_del.status_code == 200
    assert r_del.json() == {"deleted": True, "id": "charte-ete-2"}
    assert client.delete("/api/themes/inexistant").status_code == 404
    assert [t["id"] for t in client.get("/api/themes").json()] == ["charte-ete"]


def test_render_avec_custom_theme_objet_et_id(monkeypatch, tmp_path):
    fichier_themes = tmp_path / "data" / "custom_themes.json"
    monkeypatch.setenv("SLIDEFORGE_THEMES_FILE", str(fichier_themes))

    theme = {
        "name": "Atelier Studio",
        "bg_light": "#FFFDF8",
        "bg_dark": "#101522",
        "text_light": "#161B26",
        "text_dark": "#F8FAFC",
        "muted": "#64748B",
        "accent": "#E11D48",
        "accent_2": "#FB7185",
        "font_heading": '"Georgia", serif',
        "font_body": '"Inter", sans-serif',
        "card_radius": 14,
        "card_style": "brutalist",
        "bg_pattern": "dots",
        "logo_data_url": PIXEL_PNG_BASE64,
    }
    saved = client.post("/api/themes", json=theme).json()
    slides = [
        {"layout": "hero_title", "theme": "dark", "headline": "Thème sur mesure"},
        {"layout": "three_pillars", "theme": "light", "headline": "Trois axes", "body_items": ["A : 1", "B : 2", "C : 3"]},
    ]

    # 1. Rendu avec l'objet custom_theme en direct (avant sauvegarde)
    r_inline = client.post("/api/render", json={"title": "Deck Custom", "slides": slides, "custom_theme": theme})
    assert r_inline.status_code == 200
    html_inline = r_inline.text
    assert 'class="deck-viewport deck"' in html_inline
    assert 'data-custom-theme="true"' in html_inline
    assert 'data-card-style="brutalist"' in html_inline
    assert 'data-bg-pattern="dots"' in html_inline
    assert "--bg-light: #FFFDF8;" in html_inline
    assert "--bg-dark: #101522;" in html_inline
    assert "--text-light: #161B26;" in html_inline
    assert "--text-dark: #F8FAFC;" in html_inline
    assert "--muted: #64748B;" in html_inline
    assert "--accent: #E11D48;" in html_inline
    assert "--accent-2: #FB7185;" in html_inline
    assert "--card-radius: 14px;" in html_inline
    assert 'class="slide-footer"' in html_inline
    assert f'src="{PIXEL_PNG_BASE64}"' in html_inline

    # 2. Rendu via custom_theme_id sauvegardé
    r_by_id = client.post(
        "/api/render",
        json={"title": "Deck Custom ID", "slides": slides, "custom_theme_id": saved["id"]},
    )
    assert r_by_id.status_code == 200
    assert 'data-card-style="brutalist"' in r_by_id.text
    assert "--accent: #E11D48;" in r_by_id.text

    # 3. ID inconnu -> 404
    r_missing = client.post(
        "/api/render",
        json={"title": "Deck Inconnu", "slides": slides, "custom_theme_id": "introuvable"},
    )
    assert r_missing.status_code == 404


def test_render_et_memo_en_anglais():
    slides = [
        {"layout": "hero_title", "theme": "dark", "headline": "Launch 2026", "speaker_notes": "Welcome everyone."},
        {"layout": "split_visual", "theme": "light", "headline": "Extra detail", "is_appendix": True},
    ]
    r_deck = client.post("/api/render", json={"title": "Launch 2026", "slides": slides, "language": "en"})
    assert r_deck.status_code == 200
    assert 'lang="en"' in r_deck.text
    assert "Presentation shortcuts" in r_deck.text
    assert "Timer &amp; Pace Coach" in r_deck.text or "Timer & Pace Coach" in r_deck.text
    assert "Q&amp;A Appendix" in r_deck.text

    r_memo = client.post("/api/render/memo", json={"title": "Launch 2026", "slides": slides, "language": "en"})
    assert r_memo.status_code == 200
    assert 'lang="en"' in r_memo.text
    assert "SlideForge Speaker Cue Card" in r_memo.text
    assert "Print / Save as PDF" in r_memo.text


def test_crud_historique_presentations(monkeypatch, tmp_path):
    fichier_hist = tmp_path / "data" / "history.json"
    monkeypatch.setenv("SLIDEFORGE_HISTORY_FILE", str(fichier_hist))

    # Liste vide + création auto du fichier
    r_empty = client.get("/api/history")
    assert r_empty.status_code == 200
    assert r_empty.json() == []
    assert fichier_hist.is_file()

    # Création d'une présentation dans l'historique
    payload = {
        "title": "Revue Produit Q2",
        "subtitle": "Comex",
        "style": "editorial",
        "duration_minutes": 15,
        "audience_preset": "direction",
        "language": "fr",
        "slides": [
            {"layout": "hero_title", "theme": "dark", "headline": "Revue Produit Q2"},
            {"layout": "big_stat", "theme": "light", "headline": "Adoption", "stat": "82 %"},
            {"layout": "split_visual", "theme": "dark", "headline": "Détails", "is_appendix": True},
        ],
    }
    r_create = client.post("/api/history", json=payload)
    assert r_create.status_code == 200
    summary = r_create.json()
    assert summary["id"]
    assert summary["title"] == "Revue Produit Q2"
    assert summary["slide_count"] == 2
    assert summary["appendix_count"] == 1
    assert summary["preview_slide"]["headline"] == "Revue Produit Q2"

    # Lecture complète par ID
    r_get = client.get(f"/api/history/{summary['id']}")
    assert r_get.status_code == 200
    full = r_get.json()
    assert len(full["slides"]) == 3
    assert full["style"] == "editorial"

    # Mise à jour existante (préserve l'id et created_at)
    r_upd = client.post("/api/history", json={**payload, "id": summary["id"], "title": "Revue Produit Q2 (v2)"})
    assert r_upd.status_code == 200
    assert r_upd.json()["id"] == summary["id"]
    assert r_upd.json()["title"] == "Revue Produit Q2 (v2)"
    assert len(client.get("/api/history").json()) == 1

    # Suppression + 404 sur absent
    r_del = client.delete(f"/api/history/{summary['id']}")
    assert r_del.status_code == 200
    assert r_del.json() == {"deleted": True, "id": summary["id"]}
    assert client.get(f"/api/history/{summary['id']}").status_code == 404
    assert client.delete(f"/api/history/{summary['id']}").status_code == 404
    assert client.get("/api/history").json() == []











def test_nettoyer_svg_liste_blanche_ferme_les_contournements():
    nettoyer = backend_main._nettoyer_svg
    # Lien javascript: masqué par une entité : l'ancienne version par regex le laissait passer.
    sortie = nettoyer('<svg><a href="javascript&#58;alert(1)"><text>x</text></a><rect width="5" height="5"/></svg>')
    assert sortie is not None
    assert "javascript" not in sortie.lower()
    assert "<rect" in sortie
    # Animation qui réécrit un lien, image en data:, style et gestionnaires d'événement
    sortie = nettoyer(
        '<svg xmlns="http://www.w3.org/2000/svg">'
        '<animate attributeName="href" values="jav&#x61;script:alert(1)"/>'
        '<image href="data:image/svg+xml,x"/>'
        '<style>@import url(https://evil.example/x.css)</style>'
        '<rect fill="url(https://evil.example/p.svg)" stroke="url(#degrade)" onload="x()" width="2" height="2"/>'
        '</svg>'
    )
    assert sortie is not None
    for interdit in ("animate", "<image", "<style", "evil.example", "onload", "javascript"):
        assert interdit not in sortie
    assert 'stroke="url(#degrade)"' in sortie
    # Entité XML déclarée (attaque « billion laughs ») : refusé
    assert nettoyer('<!DOCTYPE svg [<!ENTITY a "aaaa">]><svg>&a;</svg>') is None
    # SVG mal formé : refusé plutôt que rendu à moitié
    assert nettoyer("<svg><rect></svg>") is None


def test_nettoyer_svg_garde_un_schema_normal():
    svg = (
        '<svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">'
        '<defs><linearGradient id="g"><stop offset="0" stop-color="var(--accent)"/></linearGradient></defs>'
        '<rect x="10" y="10" width="200" height="100" rx="12" fill="url(#g)" stroke="var(--muted)"/>'
        '<text x="110" y="60" text-anchor="middle" fill="currentColor" font-size="20">Coûts &amp; délais&nbsp;→</text>'
        "</svg>"
    )
    sortie = backend_main._nettoyer_svg(svg)
    assert sortie is not None
    assert 'fill="url(#g)"' in sortie
    assert 'stop-color="var(--accent)"' in sortie
    assert "Coûts &amp; délais" in sortie
    assert 'viewBox="0 0 800 450"' in sortie


def test_dossier_donnees_exe_hors_du_dossier_temporaire(monkeypatch, tmp_path):
    """L'exe (onefile) ne doit pas écrire dans son dossier de décompression, effacé à la fermeture."""
    monkeypatch.delenv("SLIDEFORGE_DATA_DIR", raising=False)
    monkeypatch.delenv("SLIDEFORGE_HISTORY_FILE", raising=False)
    monkeypatch.delenv("SLIDEFORGE_THEMES_FILE", raising=False)
    monkeypatch.setattr(sys, "frozen", True, raising=False)
    monkeypatch.setattr(sys, "_MEIPASS", str(tmp_path / "meipass"), raising=False)
    monkeypatch.setattr(sys, "platform", "win32")
    monkeypatch.setenv("APPDATA", str(tmp_path / "roaming"))

    assert backend_main._fichier_historique() == tmp_path / "roaming" / "SlideForge" / "history.json"
    assert backend_main._fichier_themes_personnalises() == tmp_path / "roaming" / "SlideForge" / "custom_themes.json"

    monkeypatch.setattr(sys, "platform", "darwin")
    monkeypatch.setattr(Path, "home", lambda: tmp_path / "maison")
    assert backend_main._dossier_donnees() == tmp_path / "maison" / "Library" / "Application Support" / "SlideForge"


def test_dossier_donnees_surcharge(monkeypatch, tmp_path):
    monkeypatch.delenv("SLIDEFORGE_HISTORY_FILE", raising=False)
    monkeypatch.setenv("SLIDEFORGE_DATA_DIR", str(tmp_path))
    assert backend_main._fichier_historique() == tmp_path / "history.json"


def test_pied_de_page(monkeypatch, tmp_path):
    monkeypatch.setenv("SLIDEFORGE_HISTORY_FILE", str(tmp_path / "history.json"))
    slides = [{"layout": "hero_title", "theme": "dark", "headline": "Titre"}]
    pied = {"footer_text": "Équipe <produit>  \n · Confidentiel", "footer_image": PIXEL_PNG_BASE64}

    html = client.post("/api/render", json={"slides": slides, **pied}).text
    assert '<span class="slide-footer-text">Équipe &lt;produit&gt; · Confidentiel</span>' in html
    assert f'<img class="slide-footer-logo" src="{PIXEL_PNG_BASE64}"' in html
    assert '<footer class="slide-footer">' not in client.post("/api/render", json={"slides": slides}).text

    # Une image distante est refusée : l'export doit marcher hors ligne
    distant = {"slides": slides, "footer_image": "https://example.com/logo.png"}
    assert client.post("/api/render", json=distant).status_code == 422

    # Gardé avec la présentation, et présent dans la liste pour son aperçu
    resume = client.post("/api/history", json={"title": "Deck", "slides": slides, **pied}).json()
    assert resume["footer_text"] == "Équipe <produit> · Confidentiel"
    assert client.get(f"/api/history/{resume['id']}").json()["footer_image"] == PIXEL_PNG_BASE64
