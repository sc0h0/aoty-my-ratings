// Resolve titles independently of whatever ratings happen to be cached.
// A cover and its title often link to the same album in one card.
function needleTargets() {
  const cards = [
    '.listSummaryRow', '.albumBlock', '.albumListRow', '.albumHeadline',
    '.userListRow', '.userListBlock', '.listItem', '.listItemSmall',
    '.albumReviewRow', '.userReviewBlock', '.feedAlbumRow', '.mustHearLogRow',
    '.searchResult', '.discographyRow', '.releaseRow', '.listRow', 'tr', 'li'
  ].join(',')
  const titles = '.albumTitle, .albumListTitle, .albumName'
  const exclude = [
    'nav', '#nav', '#header', 'footer', '#footer', '[role="navigation"]',
    '.navBlock', '.profileNav', '.dotDropMenu', '.filterRow', '.albumListLinks',
    '.commentText', '.reviewText', '.albumReviewText', '.blurb', '.pointsTable',
    '.trackList', '.trackListTable', '.songTitle', '.songAlbum', '.songRatings',
    '.albumBlock.video', '.musicVideo', '.ratingBlock', '.ratingRow', '.albumActions',
    '.artistTitle', '.albumListArtist', '.albumListScoreContainer', '.summaryPoints',
    'button', '[hidden]', '[aria-hidden="true"]'
  ].join(',')
  const direct = /^\/album\/(\d+)(?:-[^/]+|\.php)?\/?$/i
  const pageId = location.pathname.match(direct)?.[1]
  function idOf(link) {
    if (!link || !/^(?:www\.)?albumoftheyear\.org$/i.test(link.hostname)) return
    return link.pathname.match(direct)?.[1]
  }

  const targets = []
  const used = new Set()
  function add(id, anchor, card) {
    if (!id || used.has(card)) return
    targets.push({id, anchor, card})
    used.add(card)
  }

  for (const title of document.querySelectorAll(titles)) {
    if (title.closest(exclude) || title.querySelector(titles)) continue
    const card = title.closest(cards) || title
    const link = title.closest('a[href]') || title.querySelector('a[href*="/album/"]')
    if (link && !idOf(link)) continue
    if (title.querySelector('a[href*="/song/"]') || card.querySelector('.songTitle')) continue
    let id = idOf(link)
    if (!id && card.matches('.albumHeadline')) id = pageId
    if (!id) {
      const data = card.dataset.albumId || card.querySelector('[data-album-id]')?.dataset.albumId
      if (/^\d+$/.test(data)) id = data
      else id = idOf(card.querySelector('a[href*="/album/"]'))
    }
    if (title.textContent.trim()) add(id, title, card)
  }

  if (pageId) {
    const heading = document.querySelector('.albumHeadline h1, .albumHeader h1, h1.albumHeadline')
    if (heading && !heading.querySelector(titles) && !heading.closest(exclude)) {
      add(pageId, heading, heading.closest('.albumHeadline') || heading)
    }
  }

  // Simple discographies, feeds and search results sometimes use bare links.
  for (const link of document.querySelectorAll('a[href*="/album/"]')) {
    const id = idOf(link)
    if (!id || link.closest(exclude) || link.closest(titles) || link.querySelector(titles)) continue
    const card = link.closest(cards) || link
    if (used.has(card) || card.querySelector('.songTitle')) continue
    if (link.querySelector('img, svg, .image, .cover') || link.closest('.image, .cover')) continue
    const text = link.textContent.trim()
    if (!text || /^(?:view|more|review|reviews|details|listen|rate|save|\d+ points|https?:\/\/.*)$/i.test(text)) continue
    // Skip inline prose, such as the year-end list's paragraph of mentions.
    if (card === link && [...link.parentNode.childNodes].some(node =>
      node.nodeType === Node.TEXT_NODE && node.textContent.trim())) continue
    add(id, link, card)
  }
  return targets
}
