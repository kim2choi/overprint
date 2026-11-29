"""Build the single-file edition from the local source files."""
from pathlib import Path
import re

root = Path(__file__).resolve().parent
page = (root / "index.html").read_text(encoding="utf-8")
css = (root / "studio.css").read_text(encoding="utf-8")
page = page.replace('<link rel="stylesheet" href="studio.css">', f"<style>\n{css}</style>")

tags = re.compile(r'  <script defer src="([^"]+)"></script>\n')
scripts = []
for filename in tags.findall(page):
    code = (root / filename).read_text(encoding="utf-8")
    if "</script" in code.lower():
        raise ValueError(f"Escape the inline script end tag in {filename}")
    scripts.append(f"<script>\n{code}</script>")
page = tags.sub("", page).replace("</body>", "\n".join(scripts) + "\n</body>")
(root / "Overprint.html").write_text(page, encoding="utf-8")
