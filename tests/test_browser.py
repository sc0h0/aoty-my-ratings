"""Run the packaged MV3 extension in Chrome for Testing, offline."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

from tools.package import build

BASE = 'https://www.albumoftheyear.org'
LIST = BASE + '/list/summary/2026/'
PROFILE = BASE + '/user/listener/ratings/'
NAV = '<div id="nav"><a href="/user/listener/">listener</a></div>'
ROWS = ''.join(f"""
    <div class="listSummaryRow">
      <h2 class="albumTitle listSummary"><a href="/album/{n}-release.php">Release {n}</a></h2>
      <h3 class="artistTitle">Artist</h3>
    </div>""" for n in range(1, 4))
GRID = """<div id="albumOutput"><div class="albumBlock">
    <a href="/album/2-release.php"><div class="albumTitle">Release 2</div></a>
    <div class="ratingBlock"><div class="rating">91</div></div>
    </div></div>"""
PANEL = """
    <div class="albumCriticScoreBox"><div class="rating">91</div></div>
    <div class="albumUserScoreBox"><div class="rating">83</div></div>
    <div class="yourRatingContainer">
      <div class="content">
        <div>Listened Like Save</div>
        <a href="/user/listener/">listener</a>
        <div class="ratingBlock yourOwn"><div class="rating">85</div></div>
      </div>
    </div>"""
PAGER = """<div class="pageSelectRow"><div class="current">1</div>
    <a href="/user/listener/ratings/2/">2</a><a href="/user/listener/ratings/8/">8</a></div>"""
SNAPSHOT = dict(user="listener", scores={"1": 85, "2": 0})
VISIBLE = '.albumTitle :is(.needle-rating, .needle-score):visible'


class NeedleBrowser(TestCase):
    def start(self, personal=True, extra_copy=False, source=False):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        folders = []
        for name, data in [('primary', SNAPSHOT if personal else None), ('second', None)]:
            if name == 'second' and not extra_copy:
                break
            archive = root / (name + '.zip')
            build(archive, data)
            with ZipFile(archive) as z:
                z.extractall(root / name)
            folders.append(str(root / name))

        if source:
            folders = [str(Path('extension').resolve())]
        pw = sync_playwright().start()
        self.addCleanup(pw.stop)
        paths = ','.join(folders)
        ctx = pw.chromium.launch_persistent_context(
            root / 'profile', channel='chromium', headless=True,
            args=['--disable-extensions-except=' + paths, '--load-extension=' + paths],
        )
        self.addCleanup(ctx.close)

        def serve(route):
            url = urlsplit(route.request.url)
            if url.hostname != 'www.albumoftheyear.org' or route.request.resource_type != 'document':
                route.abort()
                return
            if url.path.startswith('/list/'):
                content = ROWS
            elif url.path.startswith('/album/'):
                content = PANEL
            else:
                content = GRID + PAGER
            route.fulfill(content_type='text/html', body=NAV + content)

        ctx.route('https://**/*', serve)
        page = ctx.pages[0]
        page.goto(LIST)
        return page

    def test_old_dash_cannot_overwrite_a_score(self):
        page = self.start(extra_copy=True)
        labels = page.locator(VISIBLE)
        expect(labels).to_have_text(['85', '0', '—'])
        # v0.5 tries to update or replace every .needle-score after DOM changes.
        page.evaluate("""() => {
          for (const title of document.querySelectorAll('.albumTitle')) {
            const old = document.createElement('span')
            old.className = 'needle-score unknown'
            old.textContent = '—'
            title.append(old)
          }
        }""")
        expect(page.locator('.needle-score')).to_have_count(3)
        expect(labels).to_have_text(['85', '0', '—'])
        expect(page.locator('.needle-empty:visible')).to_have_count(0)
        page.reload()
        expect(labels).to_have_text(['85', '0', '—'])

    def test_empty_build_and_cross_tab_storage(self):
        page = self.start(personal=False)
        expect(page.locator('.needle-empty')).to_be_visible()
        expect(page.locator(VISIBLE)).to_have_count(0)
        ratings = page.context.new_page()
        ratings.goto(PROFILE)
        expect(page.locator(VISIBLE)).to_have_text(['—', '91', '—'])
        expect(page.locator('.needle-empty')).to_have_count(0)
        page.reload()
        expect(page.locator(VISIBLE)).to_have_text(['—', '91', '—'])

    def test_account_switch_and_changed_rating(self):
        page = self.start()
        expect(page.locator(VISIBLE)).to_have_text(['85', '0', '—'])
        ratings = page.context.new_page()
        ratings.goto(PROFILE)
        expect(page.locator(VISIBLE)).to_have_text(['85', '91', '—'])
        page.evaluate("""() => {
          document.querySelector('#nav').innerHTML = '<a href="/user/another/">another</a>'
        }""")
        expect(page.locator(VISIBLE)).to_have_count(0)
        expect(page.locator('.needle-empty')).to_contain_text('another')

    def test_source_folder_import_preserves_existing_and_zero(self):
        page = self.start(source=True)
        ratings = page.context.new_page()
        ratings.goto(PROFILE)
        labels = page.locator(VISIBLE)
        expect(labels).to_have_text(['—', '91', '—'])
        expect(labels.first).to_have_attribute('title', 'listener · Partial history. Open Needle to load more ratings.')
        # Locate the installed extension. Use the actual file picker and Chrome storage.
        settings = page.context.new_page()
        settings.goto('chrome://extensions')
        extension = settings.locator('extensions-item').filter(has_text='Needle')
        extension_id = extension.get_attribute('id')
        settings.goto('chrome-extension://' + extension_id + '/popup.html')
        with page.context.expect_page() as opened:
            settings.get_by_role('link', name='Import ratings').click()
        settings = opened.value
        picker = settings.locator('input')
        status = settings.get_by_role('status')

        def load(scores):
            picker.set_input_files(dict(name='backup.json', mimeType='application/json',
                                         buffer=json.dumps(dict(user='listener', scores=scores)).encode()))

        load({'1': 77, '3': 101})
        expect(status).to_contain_text('whole-number')
        expect(labels).to_have_text(['—', '91', '—'])
        load({'1': 85, '2': 25, '3': 0})
        expect(status).to_contain_text('2 added · 1 already saved')
        expect(labels).to_have_text(['85', '91', '0'])
        load({'1': 0, '2': 90, '3': 85})
        expect(status).to_contain_text('0 added · 3 already saved')
        page.reload()
        expect(labels).to_have_text(['85', '91', '0'])

    def test_personal_album_panel_ignores_other_scores(self):
        page = self.start(source=True)
        album = page.context.new_page()
        album.goto(BASE + '/album/1-release.php')
        expect(page.locator(VISIBLE)).to_have_text(['85', '—', '—'])
        album.locator('.ratingBlock.yourOwn .rating').evaluate("node => node.textContent='0'")
        expect(page.locator(VISIBLE)).to_have_text(['0', '—', '—'])
        album.locator('.yourRatingContainer').evaluate("node => node.remove()")
        album.locator('.albumUserScoreBox .rating').evaluate("node => node.textContent='62'")
        page.reload()
        expect(page.locator(VISIBLE)).to_have_text(['0', '—', '—'])
