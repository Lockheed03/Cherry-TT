from pathlib import Path

ROOT = Path(__file__).resolve().parent

template = (ROOT / "index.template.html").read_text(encoding="utf-8")
css = (ROOT / "styles.css").read_text(encoding="utf-8")
data = (ROOT / "timetable-data.js").read_text(encoding="utf-8")
app = (ROOT / "app.js").read_text(encoding="utf-8")

# Embed the CSS, timetable data, and app logic in index.html. This lets the page
# work even when Windows opens index.html from the ZIP's temporary preview path.
template = template.replace(
    '  <link rel="stylesheet" href="./styles.css" />',
    "  <style>\n" + css + "\n  </style>",
)
template = template.replace(
    '  <script src="./timetable-data.js" defer></script>\n  <script src="./app.js" defer></script>',
    "",
)
template = template.replace(
    "</body>",
    "  <script>\n" + data + "\n  </script>\n"
    "  <script>\n" + app + "\n  </script>\n</body>",
)
template = template.replace(
    "Check that timetable-data.js is included beside index.html.",
    "The timetable data is built into this page. Try refreshing the page.",
)
(ROOT / "index.html").write_text(template, encoding="utf-8")
print("Built self-contained index.html")
