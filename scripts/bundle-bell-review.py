"""Emit the admin-only preview seed from the built Kidsland static site.

Usage: python scripts/bundle-bell-review.py path/to/belland/dist > belland-seed.sql
The generated SQL is applied separately; the game source is not under the public dist.
"""
import re
import sys
from pathlib import Path

source = Path(sys.argv[1])
read = lambda name: (source / name).read_text(encoding="utf-8")
html = read("index.html")
for name in ("style.css", "bell.css", "kids.css", "kids-percussion.css", "kids-tonal.css"):
    css = read(name)
    if name == "bell.css":
        css += "\n@media(orientation:landscape) and (max-height:380px){header{padding-inline-end:110px}}"
    html, count = re.subn(r'<link rel="stylesheet" href="' + re.escape(name) + r'[^"]*">', lambda _: "<style>" + css + "</style>", html, count=1)
    assert count == 1, name
for name in ("orientation.js", "songs.js", "game.js", "kids-percussion.js", "kids-tonal.js", "kids.js"):
    js = read(name)
    html, count = re.subn(r'<script defer src="' + re.escape(name) + r'[^"]*"></script>', lambda _: "<script>" + js.replace("</script", "<\\/script") + "</script>", html, count=1)
    assert count == 1, name
# Inline JS now goes at end of body (inlining drops defer semantics).
scripts = re.findall(r"<script>.*?</script>", html, flags=re.S)
assert len(scripts) == 6
html = re.sub(r"<script>.*?</script>", "", html, flags=re.S)
html = html.replace("</body>", "".join(scripts) + "</body>", 1)
# This copy is a sandboxed srcdoc played inside the academy domain.
html = re.sub(r'<link data-standalone [^>]+>', '', html)
html = html.replace('src="kids-photos/', 'src="https://avayehezardastan.com/kids-photos/')
assert "$belland_manager_html$" not in html
print(f"""insert into public.academy_manager_previews(slug,html)
values ('belland',$belland_manager_html${html}$belland_manager_html$)
on conflict (slug) do update set html = excluded.html, updated_at = now();""")
