"""Emit the admin-only preview seed from the built Belland static site.

Usage: python scripts/bundle-bell-review.py path/to/belland/dist > belland-seed.sql
The generated SQL is applied separately; the game is not under the public dist.
"""
import re
import sys
from pathlib import Path

source = Path(sys.argv[1])
read = lambda name: (source / name).read_text(encoding="utf-8")
html = read("index.html")
for name in ("style.css", "bell.css"):
    css = read(name)
    if name == "bell.css":
        css += "\n@media(orientation:landscape) and (max-height:380px){header{padding-inline-end:110px}}"
    html, count = re.subn(r'<link rel="stylesheet" href="' + re.escape(name) + r'[^"]*">', lambda _: "<style>" + css + "</style>", html, count=1)
    assert count == 1, name
for name in ("orientation.js", "songs.js", "game.js"):
    js = read(name)
    html, count = re.subn(r'<script defer src="' + re.escape(name) + r'[^"]*"></script>', lambda _: "<script>" + js.replace("</script", "<\\/script") + "</script>", html, count=1)
    assert count == 1, name
# Inline JS now goes at end of body (inlining drops defer semantics).
scripts = re.findall(r"<script>.*?</script>", html, flags=re.S)
assert len(scripts) == 3
html = re.sub(r"<script>.*?</script>", "", html, flags=re.S)
html = html.replace("</body>", "".join(scripts) + "</body>", 1)
assert "$belland_manager_html$" not in html
print(f"""insert into public.academy_manager_previews(slug,html)
values ('belland',$belland_manager_html${html}$belland_manager_html$)
on conflict (slug) do update set html = excluded.html, updated_at = now();""")
