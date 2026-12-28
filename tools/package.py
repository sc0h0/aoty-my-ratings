"""Package only the extension code. No user data or optional snapshots."""
import argparse
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

SOURCE = Path(__file__).resolve().parents[1] / "extension"
FILES = ("manifest.json", "session.js", "album.js", "ratings.js", "targets.js",
         "list.js", "list.css", "popup.html", "popup.js", "ui.css")


def build(output):
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        for name in FILES:
            archive.write(SOURCE / name, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    build(parser.parse_args().output)
