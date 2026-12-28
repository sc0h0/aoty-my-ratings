# Needle

An independent Chrome extension for Album of the Year. See your rating below each album on year-end summaries and compatible grids.

## Install

1. Extract the ZIP to a folder you plan to keep.
2. Open chrome://extensions, enable Developer mode and click Load unpacked.
3. Select the folder containing manifest.json (extension in this repo).
4. Reload an AOTY list. Personal builds include a snapshot. The generic build starts empty. Click any badge to add or change a local rating for free. This does not update your AOTY account.
5. Optional sync replaces local edits. [AOTY terms](https://www.albumoftheyear.org/terms-of-use/) require written permission for automated access. Only with that permission, open Needle, enter your username and keep the popup open until sync finishes.

## Privacy and limits

A personal ZIP contains its original ratings in defaults.js. Keep it private. Clear saved ratings hides the snapshot and clears edits. To remove the embedded data, uninstall and delete the files. The repository has no personal snapshot.

Only the optional sync requests public ratings pages, directly from www.albumoftheyear.org without credentials. Needle stores local changes in chrome.storage.local. No analytics or external server. Scores displayed in the page are visible to page scripts.

“No saved rating” means absent from the snapshot. Listening history is separate. A blocked or unreadable page, empty profile or interrupted sync leaves the last completed sync in place. The extension relies on AOTY markup and supports up to 500 pages. No affiliation with AOTY.

## Smoke test

Open /list/summary/2026/ and check for one badge per row. Enter a score of zero and verify it persists across reloads. Clear saved ratings and check that all badges offer to add a rating.

## Packaging

Run `cd extension && zip -r ../needle.zip .` from the repository root. No build step or dependencies.
