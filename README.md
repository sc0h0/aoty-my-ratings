# Needle

An independent Chrome extension for Album of the Year. See your rating below each album on year-end summaries and compatible grids.

## Install

1. Extract the ZIP to a folder you plan to keep.
2. Open chrome://extensions, enable Developer mode and click Load unpacked.
3. Select the folder containing manifest.json (extension in this repo).
4. Open Needle from the Extensions menu. Enter your public AOTY username and choose Sync ratings. Keep the popup open until the count appears.
5. Open or reload an AOTY list. Sync again after you change ratings.

## Privacy and limits

Needle requests public ratings pages directly from www.albumoftheyear.org without credentials. It stores the username, album IDs, scores and sync time in chrome.storage.local. Clear saved ratings removes them. No analytics or external server. Like other page annotations, visible scores can be read by scripts on the AOTY page.

Not rated means absent from the saved public ratings. Listening history is separate. A blocked or unreadable page, empty profile or interrupted sync leaves the last completed sync in place. The extension relies on AOTY markup and supports up to 500 pages. No affiliation with AOTY.

## Smoke test

Use a public profile with multiple pages. Compare scores on /list/summary/2026/ to individual profile entries. Check that each row has one badge and a score of zero remains visible. Try an invalid username, confirm previous scores remain, then clear saved ratings and check all badges disappear.

## Packaging

Run `cd extension && zip -r ../needle.zip .` from the repository root. No build step or dependencies.
