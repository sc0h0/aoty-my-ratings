"""Create a Needle ZIP. Optional snapshot JSON is read locally, never downloaded."""
import argparse
import json
import re
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

SOURCE = Path(__file__).resolve().parents[1] / "extension"


def build(output, snapshot=None):
    manifest = json.loads((SOURCE / "manifest.json").read_text())
    if snapshot is not None:
        user = snapshot["user"]
        scores = snapshot["scores"]
        albums = snapshot.get("albums", {})
        if not re.fullmatch(r"[\w.-]+", user) or not scores:
            raise ValueError("Expected a username and at least one score")
        for key, score in scores.items():
            if not key.isdecimal() or type(score) is not int or not 0 <= score <= 100:
                raise ValueError("Expected numeric album IDs and integer ratings out of 100")
        for key, pair in albums.items():
            if key not in scores or not isinstance(pair, list) or len(pair) != 2 or not all(isinstance(t, str) for t in pair):
                raise ValueError("Expected artist and title for each supplied album")
        snapshot = dict(user=user, scores=scores, albums=albums)
        manifest["name"] = f"Needle • {user} • {len(scores)} ratings"
        manifest["action"]["default_title"] = manifest["name"]

    # Keep the library and reader together even if someone replaces a file.
    manifest["content_scripts"][0]["js"] = ["album.js", "list.js"]
    script = "const needleDefault = " + json.dumps(snapshot) + ";\n" + (SOURCE / "list.js").read_text()
    with ZipFile(output, "w", ZIP_DEFLATED) as archive:
        archive.writestr("manifest.json", json.dumps(manifest, indent=2))
        archive.writestr("list.js", script)
        for name in ("list.css", "album.js", "popup.html", "popup.js", "import.html", "import.js", "ui.css"):
            archive.write(SOURCE / name, name)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", type=Path)
    parser.add_argument("--snapshot", type=Path)
    args = parser.parse_args()
    build(args.output, json.loads(args.snapshot.read_text()) if args.snapshot else None)
