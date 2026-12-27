#!/usr/bin/env python3
"""
Programmatic SEO Static Site Generator for LocalBox Tools.
Generates dist/ with 18+ standalone tool pages, Privacy/About pages (AdSense-ready),
JSON-LD structured data, sitemap.xml, robots.txt, and ads.txt.
"""

from __future__ import annotations

import datetime as dt
import html
import json
import shutil
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
CONFIG_PATH = BASE_DIR / "site_config.json"
CATALOG_PATH = BASE_DIR / "tools_catalog.json"
ASSETS_DIR = BASE_DIR / "assets"
DIST_DIR = BASE_DIR / "dist"


def esc(text: str) -> str:
    return html.escape(str(text), quote=True)


def adsense_head(pub_id: str) -> str:
    if not pub_id:
        return ""
    return (
        f'<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client={esc(pub_id)}" '
        f'crossorigin="anonymous"></script>'
    )


def ad_slot_html(pub_id: str, label: str = "Advertisement") -> str:
    if not pub_id:
        return ""
    return (
        f'<div class="ad-slot" aria-label="{esc(label)}"><ins class="adsbygoogle" style="display:block;width:100%" '
        f'data-ad-client="{esc(pub_id)}" data-ad-format="auto" data-full-width-responsive="true"></ins>'
        f'<script>(adsbygoogle = window.adsbygoogle || []).push({{}});</script></div>'
    )


def render_layout(
    *,
    cfg: dict[str, Any],
    title: str,
    description: str,
    canonical_path: str,
    body_html: str,
    rel_root: str = "",
    keywords: str = "",
    json_ld: dict[str, Any] | list[dict[str, Any]] | None = None,
) -> str:
    domain = cfg["domain"].rstrip("/")
    canonical = f"{domain}{canonical_path}"
    pub_id = cfg.get("adsense_pub_id", "").strip()
    gsc_token = cfg.get("google_site_verification", "").strip()
    gsc_meta = f'<meta name="google-site-verification" content="{esc(gsc_token)}" />' if gsc_token else ""
    ld_html = ""
    if json_ld:
        ld_html = f'<script type="application/ld+json">{json.dumps(json_ld, ensure_ascii=False)}</script>'
    kw_meta = f'<meta name="keywords" content="{esc(keywords)}">' if keywords else ""

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  {gsc_meta}
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(description)}">
  {kw_meta}
  <link rel="canonical" href="{esc(canonical)}">
  <meta property="og:title" content="{esc(title)}">
  <meta property="og:description" content="{esc(description)}">
  <meta property="og:type" content="website">
  <meta property="og:url" content="{esc(canonical)}">
  <link rel="stylesheet" href="{rel_root}assets/style.css">
  {adsense_head(pub_id)}
  {ld_html}
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="{rel_root}index.html">
        <span class="brand-badge">LB</span>
        <span>{esc(cfg["site_name"])}</span>
      </a>
      <nav class="nav-links">
        <a href="{rel_root}index.html">All Tools</a>
        <a href="{rel_root}about/index.html">About</a>
        <a href="{rel_root}privacy/index.html">Privacy</a>
      </nav>
    </div>
  </header>
  <main class="container">
    {body_html}
  </main>
  <footer class="site-footer">
    <div class="container footer-inner">
      <div>&copy; {cfg["year"]} {esc(cfg["site_name"])}. All tools run 100% locally in your browser.</div>
      <div>
        <a href="{rel_root}about/index.html">About</a> &middot;
        <a href="{rel_root}privacy/index.html">Privacy Policy</a> &middot;
        <a href="{rel_root}sitemap.xml">Sitemap</a>
      </div>
    </div>
  </footer>
  <script src="{rel_root}assets/tools.js" defer></script>
</body>
</html>
"""


def build_home(cfg: dict[str, Any], tools: list[dict[str, Any]]) -> str:
    by_cat: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for t in tools:
        by_cat[t["category"]].append(t)

    sections: list[str] = []
    for cat, items in by_cat.items():
        cards = "\n".join(
            f'<a class="tool-card" href="tools/{esc(t["slug"])}/index.html">'
            f'<h3>{esc(t["name"])}</h3>'
            f'<p>{esc(t["description"])}</p>'
            f'</a>'
            for t in items
        )
        sections.append(
            f'<section class="category-section">'
            f'<h2 class="category-title">{esc(cat)} ({len(items)})</h2>'
            f'<div class="tool-grid">{cards}</div>'
            f'</section>'
        )

    body = f"""
    <section class="hero">
      <div class="privacy-pill">&#128274; 100% Client-Side &middot; Zero File Uploads &middot; Free Forever</div>
      <h1>{esc(cfg["site_name"])}</h1>
      <p>{esc(cfg["tagline"])}</p>
      <div class="search-wrap">
        <input id="home-search" class="search-input" type="search" placeholder="Search {len(tools)} tools (e.g. webp, json, csv, password, diff)..." aria-label="Search tools">
      </div>
    </section>
    {ad_slot_html(cfg.get("adsense_pub_id", ""), "Top Banner")}
    {"".join(sections)}
    """
    return render_layout(
        cfg=cfg,
        title=f'{cfg["site_name"]} — Free Offline Browser Tools (Zero Upload)',
        description=cfg["tagline"],
        canonical_path="/",
        body_html=body,
        rel_root="",
        keywords="online tools, webp to png, json formatter, csv to json, image compressor, offline browser tools",
    )


def build_tool_page(cfg: dict[str, Any], tool: dict[str, Any], all_tools: list[dict[str, Any]]) -> str:
    pub_id = cfg.get("adsense_pub_id", "").strip()
    domain = cfg["domain"].rstrip("/")
    page_url = f'{domain}/tools/{tool["slug"]}/'

    related = [t for t in all_tools if t["slug"] != tool["slug"] and t["category"] == tool["category"]]
    if len(related) < 4:
        related += [t for t in all_tools if t["slug"] != tool["slug"] and t not in related][: 4 - len(related)]

    related_html = "".join(
        f'<a class="related-chip" href="../{esc(r["slug"])}/index.html">{esc(r["name"])}</a>'
        for r in related[:6]
    )

    faq_items_html = "".join(
        f'<div class="faq-item"><h3>{esc(q)}</h3><p>{esc(a)}</p></div>'
        for q, a in tool.get("faqs", [])
    )

    json_ld = [
        {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": tool["name"],
            "url": page_url,
            "description": tool["description"],
            "applicationCategory": "UtilitiesApplication",
            "operatingSystem": "Any",
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "USD"},
        },
        {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": q,
                    "acceptedAnswer": {"@type": "Answer", "text": a},
                }
                for q, a in tool.get("faqs", [])
            ],
        },
    ]

    cfg_attr = esc(json.dumps(tool.get("config", {}), ensure_ascii=False))
    body = f"""
    <div class="breadcrumb">
      <a href="../../index.html">Home</a> / {esc(tool["category"])} / {esc(tool["name"])}
    </div>
    <div class="tool-header">
      <h1>{esc(tool["name"])}</h1>
      <p>{esc(tool["intro"])}</p>
    </div>
    <section class="workspace-card">
      <div id="tool-app" data-engine="{esc(tool["engine"])}" data-config="{cfg_attr}"></div>
    </section>
    {ad_slot_html(pub_id, "In-Content Ad")}
    <section class="content-card">
      <h2>Why use {esc(tool["name"])} locally?</h2>
      <p>Unlike traditional online converters that upload your images, spreadsheets, or API payloads to remote cloud servers, <strong>{esc(cfg["site_name"])}</strong> executes every operation inside your browser using native Web APIs. That means instant speed, zero upload wait times, and complete privacy.</p>
    </section>
    <section class="content-card">
      <h2>Frequently Asked Questions</h2>
      {faq_items_html}
    </section>
    <section class="content-card">
      <h2>Related Tools</h2>
      <div class="related-links">{related_html}</div>
    </section>
    """
    return render_layout(
        cfg=cfg,
        title=f'{tool["title"]} | {cfg["site_name"]}',
        description=tool["description"],
        canonical_path=f'/tools/{tool["slug"]}/',
        body_html=body,
        rel_root="../../",
        keywords=tool.get("keywords", ""),
        json_ld=json_ld,
    )


def build_static_info_pages(cfg: dict[str, Any]) -> dict[str, str]:
    about_body = f"""
    <div class="breadcrumb"><a href="../index.html">Home</a> / About</div>
    <section class="content-card">
      <h1>About {esc(cfg["site_name"])}</h1>
      <p>{esc(cfg["site_name"])} is a collection of fast, privacy-first browser utilities built for developers, designers, writers, and everyday office tasks.</p>
      <p>Every tool on this website runs 100% locally inside your browser using standard HTML5, Canvas, and Web Crypto APIs. We never upload, store, or inspect the files or text you process.</p>
      <p>Contact: <a href="mailto:{esc(cfg["contact_email"])}">{esc(cfg["contact_email"])}</a></p>
    </section>
    """
    privacy_body = f"""
    <div class="breadcrumb"><a href="../index.html">Home</a> / Privacy Policy</div>
    <section class="content-card">
      <h1>Privacy Policy</h1>
      <p><strong>Zero File Upload Guarantee:</strong> All image conversions, JSON/CSV transformations, password generation, and text comparisons on {esc(cfg["site_name"])} execute strictly inside your local web browser. No user input files or text are sent to our servers.</p>
      <p><strong>Advertising &amp; Cookies:</strong> We may display third-party advertisements (such as Google AdSense) to keep these utilities free. Third-party vendors, including Google, use cookies to serve ads based on a user's prior visits to this website or other websites. Users may opt out of personalized advertising by visiting Google Ads Settings.</p>
      <p><strong>Contact:</strong> For privacy inquiries, email <a href="mailto:{esc(cfg["contact_email"])}">{esc(cfg["contact_email"])}</a>.</p>
    </section>
    """
    return {
        "about/index.html": render_layout(
            cfg=cfg,
            title=f'About | {cfg["site_name"]}',
            description=f'Learn about {cfg["site_name"]} and our 100% local browser-only privacy architecture.',
            canonical_path="/about/",
            body_html=about_body,
            rel_root="../",
        ),
        "privacy/index.html": render_layout(
            cfg=cfg,
            title=f'Privacy Policy | {cfg["site_name"]}',
            description=f'Privacy Policy for {cfg["site_name"]}. Zero file uploads and transparent ad policy.',
            canonical_path="/privacy/",
            body_html=privacy_body,
            rel_root="../",
        ),
    }


def main() -> int:
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    tools = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))

    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True)
    shutil.copytree(ASSETS_DIR, DIST_DIR / "assets")

    urls: list[str] = ["/"]
    (DIST_DIR / "index.html").write_text(build_home(cfg, tools), encoding="utf-8")

    for tool in tools:
        tdir = DIST_DIR / "tools" / tool["slug"]
        tdir.mkdir(parents=True, exist_ok=True)
        (tdir / "index.html").write_text(build_tool_page(cfg, tool, tools), encoding="utf-8")
        urls.append(f'/tools/{tool["slug"]}/')

    for rel_path, content in build_static_info_pages(cfg).items():
        p = DIST_DIR / rel_path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8")
        urls.append("/" + rel_path.replace("index.html", ""))

    domain = cfg["domain"].rstrip("/")
    today = dt.date.today().isoformat()
    sitemap_entries = "\n".join(
        f"  <url><loc>{esc(domain + u)}</loc><lastmod>{today}</lastmod><changefreq>monthly</changefreq></url>"
        for u in urls
    )
    sitemap_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        f"{sitemap_entries}\n"
        "</urlset>\n"
    )
    (DIST_DIR / "sitemap.xml").write_text(sitemap_xml, encoding="utf-8")
    (DIST_DIR / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\nSitemap: {domain}/sitemap.xml\n", encoding="utf-8"
    )

    pub_id = cfg.get("adsense_pub_id", "").strip()
    if pub_id:
        clean_pub = pub_id.replace("ca-", "")
        (DIST_DIR / "ads.txt").write_text(
            f"google.com, {clean_pub}, DIRECT, f08c47fec0942fa0\n", encoding="utf-8"
        )
    else:
        (DIST_DIR / "ads.txt").write_text(
            "# Replace with your Google AdSense publisher ID once approved:\n"
            "# google.com, pub-0000000000000000, DIRECT, f08c47fec0942fa0\n",
            encoding="utf-8",
        )

    print(f"[build] Generated {len(tools)} tool pages + 3 core pages into {DIST_DIR}")
    print(f"[build] Sitemap URLs: {len(urls)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
