"""Run the unpacked source and the release ZIP in Chrome, serving all fixtures offline."""
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
from unittest import TestCase
from urllib.parse import urlsplit
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

from tools.package import build


BASE = 'https://www.albumoftheyear.org'
LIST = BASE + '/list/summary/2026/'
ALBUM = BASE + '/album/3-release.php'
RATINGS = '/user/listener/ratings/'
PAGES = [RATINGS, RATINGS + '2/']
NAV = """<div id="nav"><div class="navBlock profile">
    <div class="userName"><a href="/user/listener/">listener</a></div>
</div></div>"""
ANON = '<div id="nav"><div class="navBlock signIn"><a href="/account/">Sign In</a></div></div>'
PANEL = """
    <div class="albumHeadline"><h1 class="albumTitle">Release 3</h1></div>
    <div class="albumCriticScoreBox"><div class="rating">91</div></div>
    <div class="albumUserScoreBox"><div class="rating">83</div></div>
    <div class="yourRatingContainer">
      <div class="content">
        <div>Listened Like Save</div>
        <a href="/user/listener/">listener</a>
        <div class="ratingBlock yourOwn"><div class="rating">85</div></div>
      </div>
    </div>"""
VISIBLE = '.listSummaryRow .needle-rating-live:visible'


def row(n):
    return f"""<div class="listSummaryRow">
        <div class="listSummaryCover"><a href="/album/{n}-release.php"><img></a></div>
        <h2 class="albumTitle listSummary"><a href="/album/{n}-release.php">Release {n}</a></h2>
        <h3 class="artistTitle">Artist</h3>
    </div>"""


ROWS = ''.join(row(n) for n in (1, 2, 3))


def ratings(page):
    # The first release only appears on page two. A partial history cannot
    # distinguish that from release 3, which has no rating anywhere.
    pairs = [(2, 0)] if page == 1 else [(1, 71), (4, 100)]
    cards = ''.join(f"""<div class="albumBlock">
        <a href="/album/{n}-release.php"><div class="albumTitle">Release {n}</div></a>
        <div class="ratingBlock"><div class="rating">{score}</div></div>
    </div>""" for n, score in pairs)
    return f"""<!doctype html><title>listener's Album Ratings - Album of The Year</title>
        <div id="albumOutput">{cards}</div>
        <div class="pageSelectRow"><div class="pageSelectSmall current">{page}</div>
          <a href="{PAGES[2 - page]}"><div class="pageSelectSmall">{3 - page}</div></a>
        </div>"""


class NeedleBrowser(TestCase):
    def start(self, source=False, anonymous=False, hold_second=False, bad_page=None, first_url=LIST, require_session=False, first_page=None):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        folder = Path('extension').resolve()
        if not source:
            archive = root / 'needle.zip'
            build(archive)
            folder = root / 'unpacked'
            with ZipFile(archive) as z:
                z.extractall(folder)

        pw = sync_playwright().start()
        self.addCleanup(pw.stop)
        self.ctx = pw.chromium.launch_persistent_context(
            root / 'profile', channel='chromium', headless=True,
            args=[f'--disable-extensions-except={folder}', f'--load-extension={folder}'],
        )
        self.addCleanup(self.ctx.close)
        if require_session:
            self.ctx.add_cookies([dict(name='test_session', value='active', url=BASE,
                                       httpOnly=True, secure=True, sameSite='Strict')])
        self.fetched = []
        self.held = []
        self.unexpected = []
        self.addCleanup(self.assertEqual, self.unexpected, [])

        def serve(route):
            req = route.request
            url = urlsplit(req.url)
            if req.resource_type == 'document' and req.url in (LIST, ALBUM):
                content = PANEL if req.url == ALBUM else ROWS
                route.fulfill(content_type='text/html', body=(ANON if anonymous else NAV) + content)
            elif req.url in (BASE + path for path in PAGES) and req.method == 'GET':
                self.fetched.append(url.path)
                if hold_second and url.path == PAGES[1]:
                    self.held.append(route)
                    return
                if require_session and 'test_session=active' not in req.all_headers().get('cookie', ''):
                    route.fulfill(status=403, body='Session required')
                    return
                body = ratings(PAGES.index(url.path) + 1)
                if url.path == RATINGS and first_page is not None:
                    body = first_page
                if url.path == PAGES[1] and bad_page is not None:
                    body = bad_page
                route.fulfill(content_type='text/html', body=body)
            else:
                self.unexpected.append(req.url)
                route.abort()

        self.ctx.route('https://**/*', serve)
        self.page = self.ctx.pages[0]
        self.page.goto(first_url, wait_until='domcontentloaded')
        self.labels = self.page.locator(VISIBLE)

    def wait_for(self, condition, timeout=8):
        deadline = monotonic() + timeout
        while not condition():
            if monotonic() > deadline:
                self.fail(f'Timed out, requested {self.fetched!r}')
            self.ctx.pages[0].wait_for_timeout(50)

    def test_anon_does_not_read_ratings(self):
        self.start(anonymous=True)
        self.page.wait_for_load_state('load')
        self.page.wait_for_timeout(750)
        self.assertEqual(self.fetched, [])
        expect(self.labels).to_have_count(0)

    def test_paginated_library_dynamic_row_and_zero(self):
        self.start()
        expect(self.labels).to_have_text(['71', '0', '—'], timeout=10000)
        self.page.evaluate("html => document.body.insertAdjacentHTML('beforeend', html)", row(4))
        expect(self.labels).to_have_text(['71', '0', '—', '100'])
        self.assertEqual(self.fetched, PAGES)

    def test_partial_response_does_not_claim_missing_albums_are_unrated(self):
        self.start(bad_page='<title>Just a moment...</title>')
        expect(self.labels.first).to_have_text('?', timeout=10000)
        expect(self.labels.last).to_have_text('?')
        self.assertNotIn('—', self.labels.all_inner_texts())
        self.assertEqual(self.fetched, PAGES)

    def test_two_tabs_share_one_inflight_load(self):
        self.start(source=True, hold_second=True)
        self.wait_for(lambda: self.held)
        expect(self.labels.first).to_have_text('…')
        second = self.ctx.new_page()
        second.goto(LIST, wait_until='domcontentloaded')
        expect(second.locator(VISIBLE).first).to_have_text('…')
        self.held[0].fulfill(content_type='text/html', body=ratings(2))
        for tab in (self.page, second):
            expect(tab.locator(VISIBLE)).to_have_text(['71', '0', '—'])
        self.assertEqual(self.fetched, PAGES)

    def test_personal_panel_updates_existing_list(self):
        self.start(source=True)
        expect(self.labels).to_have_text(['71', '0', '—'], timeout=10000)
        other = self.ctx.new_page()
        other.goto(ALBUM)
        expect(self.labels.last).to_have_text('85')
        other.locator('.yourRatingContainer .rating').evaluate("el => el.textContent = '0'")
        expect(self.labels.last).to_have_text('0')
        self.assertEqual(self.fetched, PAGES)

    def test_album_opened_first_is_remembered_in_the_next_tab(self):
        self.start(source=True, first_url=ALBUM)
        # A panel can be visible even if its score was sent before the worker
        # created a library. A fresh list tab must show that score too.
        self.wait_for(lambda: len(self.fetched) == 2)
        listing = self.ctx.new_page()
        listing.goto(LIST)
        expect(listing.locator(VISIBLE)).to_have_text(['71', '0', '85'])
        self.assertEqual(self.fetched, PAGES)

    def test_last_site_tab_clears_session_while_chrome_stays_open(self):
        self.start()
        expect(self.labels).to_have_text(['71', '0', '—'], timeout=10000)
        blank = self.ctx.new_page()
        worker = self.ctx.service_workers[0]

        def has_library():
            return worker.evaluate("async () => !!(await chrome.storage.session.get('library')).library")

        self.wait_for(has_library)
        self.assertEqual(worker.evaluate('() => chrome.storage.local.get(null)'), {})
        self.page.close()
        self.wait_for(lambda: not has_library())
        self.assertEqual(worker.evaluate('() => chrome.storage.local.get(null)'), {})
        blank.goto(LIST)
        expect(blank.locator(VISIBLE)).to_have_text(['71', '0', '—'], timeout=10000)
        self.assertEqual(self.fetched, PAGES * 2)

    def test_switch_account_and_log_out_clear_old_badges_and_session(self):
        self.start(source=True)
        expect(self.labels).to_have_text(['71', '0', '—'])
        worker = self.ctx.service_workers[0]
        other = self.ctx.new_page()
        other.goto(LIST)
        expect(other.locator(VISIBLE)).to_have_text(['71', '0', '—'])
        alternate = ratings(2).split('<div class="pageSelectRow">')[0].replace(
            "listener's", "second's").replace('>71<', '>99<')
        self.ctx.route(BASE + '/user/second/ratings/', lambda route:
                       route.fulfill(body=alternate, content_type='text/html'))
        change = "html => document.querySelector('#nav').outerHTML = html"
        self.page.evaluate(change, NAV.replace('listener', 'second'))
        expect(self.labels).to_have_text(['99', '—', '—'])
        expect(other.locator(VISIBLE)).to_have_count(0)
        self.assertEqual(worker.evaluate(
            "async () => (await chrome.storage.session.get('library')).library.scores"),
            {'1': 99, '4': 100})
        self.page.evaluate(change, ANON)
        expect(self.labels).to_have_count(0)
        self.wait_for(lambda: not worker.evaluate('() => chrome.storage.session.get(null)'))
        self.page.evaluate(change, NAV)
        expect(self.labels).to_have_text(['71', '0', '—'])
        self.assertEqual(self.fetched, PAGES * 2)

    def test_multiple_layouts_avoid_covers_songs_and_review_text(self):
        self.start(source=True)
        expect(self.labels).to_have_text(['71', '0', '—'])
        html = """
            <div class="albumBlock"><a href="/album/1-release.php"><img></a>
              <a href="/album/1-release.php"><span class="albumTitle">First</span></a></div>
            <div class="searchResult"><a href="/album/2-release.php">Second</a></div>
            <div class="discographyRow"><a href="/album/4-release.php">Fourth</a></div>
            <div class="albumListRow"><div class="albumListTitle">
              <a href="/album/3-release.php">Third</a></div></div>
            <div class="reviewText"><a href="/album/2-release.php">In prose</a></div>
            <div class="albumBlock"><a href="/song/1-song.php">
              <span class="albumTitle">Song</span></a></div>
        """
        self.page.evaluate("s => document.body.insertAdjacentHTML('beforeend', s)", html)
        expect(self.page.locator('.needle-rating-live:visible')).to_have_text(
            ['71', '0', '—', '71', '0', '100', '—'])
        self.assertEqual(self.fetched, PAGES)

    def test_tab_closed_mid_read_another_tab_finishes(self):
        self.start(source=True, hold_second=True)
        self.wait_for(lambda: self.held)
        second = self.ctx.new_page()
        second.goto(LIST)
        expect(second.locator(VISIBLE).first).to_have_text('…')
        self.page.close()
        self.wait_for(lambda: len(self.held) == 2)
        self.held[0].abort()
        self.held[-1].fulfill(content_type='text/html', body=ratings(2))
        expect(second.locator(VISIBLE)).to_have_text(['71', '0', '—'])
        self.assertEqual(self.fetched, [PAGES[0], PAGES[1], PAGES[1]])

    def test_signed_in_requests_use_existing_browser_session(self):
        self.start(source=True, require_session=True)
        expect(self.labels).to_have_text(['71', '0', '—'])
        self.assertEqual(self.fetched, PAGES)
        worker = self.ctx.service_workers[0]
        self.assertNotIn('test_session', str(worker.evaluate('() => chrome.storage.session.get(null)')))
        self.assertEqual(worker.evaluate('() => chrome.storage.local.get(null)'), {})

    def test_notification_count_and_icon_titles(self):
        body = ratings(1).replace('<title>', '<title>(2) ') + '<svg><title>Menu</title></svg>'
        self.start(first_page=body)
        expect(self.labels).to_have_text(['71', '0', '—'])

    def test_one_unreadable_card_preserves_other_scores(self):
        extra = '<div class="albumBlock"><a href="/album/3-release.php">Third</a></div>'
        self.start(first_page=ratings(1).replace('<div id="albumOutput">', '<div id="albumOutput">' + extra))
        expect(self.labels).to_have_text(['71', '0', '?'])
        self.assertEqual(self.fetched, PAGES)

    def test_duplicate_pagers_with_arrow_link(self):
        body = ratings(1).replace('>2</div>', '>Next →</div>')
        self.start(first_page=body + body[body.index('<div class="pageSelectRow">'):])
        expect(self.labels).to_have_text(['71', '0', '—'])
        self.assertEqual(self.fetched, PAGES)

    def test_wrong_account_is_rejected(self):
        self.start(first_page=ratings(1).replace("listener's", "somebody's"))
        expect(self.labels).to_have_text(['?', '?', '?'])
        self.assertIn('Ratings page 1', self.labels.first.get_attribute('title'))
        self.assertEqual(self.fetched, [RATINGS])

    def test_home_grid_only_with_signed_in_session(self):
        self.start(source=True, require_session=True)
        grid = ''.join(f'<div class="albumBlock"><a href="/album/{n}-release.php">'
                       f'<img><div class="albumTitle">Album {n}</div></a></div>'
                       for n in (1, 2, 3, 4))
        self.page.evaluate("html => document.body.innerHTML = html", NAV + grid)
        expect(self.page.locator('.albumBlock .needle-rating-live:visible')).to_have_text(
            ['71', '0', '—', '100'])
        self.assertEqual(self.fetched, PAGES)

    def test_must_hear_clipped_titles_keep_rating_visible_above_year(self):
        self.start()
        grid = """
        <style>
        .albumBlock {display:inline-block;width:155px;overflow:hidden}
        .albumTitle, .albumBlock > a {display:block;white-space:nowrap;
            overflow:hidden;text-overflow:ellipsis;height:20px}
        </style>
        <div class="albumBlock">
          <a href="/album/4-release.php"><div class="albumTitle">A very long album name with an anniversary edition</div></a>
          <div class="year">2026</div>
        </div>
        <div class="albumBlock">
          <div class="albumTitle"><a href="/album/2-release.php">Another very long album name with a deluxe edition</a></div>
          <div class="year">2026</div>
        </div>"""
        self.page.evaluate("html => document.body.innerHTML = html", NAV + grid)
        expect(self.page.locator('.needle-rating-live')).to_have_text(['100', '0'])
        for card in self.page.locator('.albumBlock').all():
            self.assertTrue(card.evaluate("""card => {
                const title = card.querySelector('.albumTitle')
                const badge = card.querySelector('.needle-rating-live')
                const b = badge.getBoundingClientRect()
                return title.scrollWidth > title.clientWidth &&
                    b.top >= title.getBoundingClientRect().bottom &&
                    b.bottom <= card.querySelector('.year').getBoundingClientRect().top &&
                    [[b.left+3,b.top+3],[b.right-3,b.bottom-3]].every(
                        ([x,y]) => document.elementFromPoint(x,y) === badge)
            }"""))
