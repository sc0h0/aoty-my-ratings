(() => {
  const cards = '.listSummaryRow, .albumBlock, .albumListRow, .listItem'
  const nav = '#nav, #header, .navBlock, header, nav'
  const storage = chrome.storage.local
  const prefix = user => 'needle:' + user + ':'
  let account, scores = {}, timer, verified, storageError = false
  const observed = new WeakMap()
  const owner = needleDefault?.user.toLowerCase()
  // Content scripts run in different JS worlds but share the page DOM. Never
  // reuse the node a previous installation updates when it sees a mutation.
  const source = owner ? 'personal' : 'local'
  const badgeSelector = '.needle-rating[data-needle="' + source + '"]'
  const validScore = score => Number.isInteger(score) && score >= 0 && score <= 100
  let loaded = false, imported = false

  function currentAccount() {
    const names = new Set()
    for (const section of document.querySelectorAll(nav)) {
      for (const a of section.querySelectorAll('a[href*="/user/"]')) {
        const name = a.pathname.match(/^\/user\/([\w.-]+)\/?$/)?.[1]
        if (name && a.origin === location.origin) names.add(name.toLowerCase())
      }
    }
    if (owner) {
      for (const el of document.querySelectorAll('.navBlock, #nav *, #header *')) {
        if (el.textContent.trim().toLowerCase() === owner) return owner
      }
    }
    return names.size === 1 ? [...names][0] : ''
  }

  function readScore(card, ownGrid) {
    const field = card.querySelector('[data-my-rating], .myRating .rating, .yourRating .rating, .myRating, .yourRating')
      || (ownGrid && card.matches('#albumOutput .albumBlock') && card.querySelector('.ratingBlock .rating'))
    if (!field) return
    const raw = field.getAttribute('data-my-rating') ?? field.textContent
    const match = raw.trim().match(/^(?:(?:my|your) rating\s*:?\s*)?(\d{1,3})(?:\s*\/\s*100)?$/i)
    if (match && Number(match[1]) <= 100) return Number(match[1])
  }

  // Only count ordinary profile pages. Filtered or sorted views can repeat albums.
  let pageInfo = {}
  const historyKey = name => 'needle-history:' + name + ':'
  function recordPage(changes) {
    if (!verified || location.search) return
    const match = location.pathname.match(/^\/user\/[^/]+\/ratings\/(?:([0-9]+)\/?)?$/i)
    if (!match || !document.querySelector('#albumOutput .albumBlock .ratingBlock .rating')) return
    const number = Number(match[1] || 1)
    const pager = document.querySelector('#albumOutput .pageSelectRow, .pageSelectRow')
    if (!pager || Number(pager.querySelector('.current')?.textContent) !== number) return
    const numbers = [...pager.querySelectorAll('a')].map(a => Number(a.textContent.trim())).filter(Number.isInteger)
    const last = Math.max(number, ...numbers)
    if (last > 1 && pageInfo[number] !== last) {
      changes[historyKey(account) + number] = pageInfo[number] = last
    }
  }

  function progress() {
    const total = Math.max(0, ...Object.values(pageInfo))
    let next = 1
    while (next <= total && pageInfo[next]) next++
    return {total, seen: Object.keys(pageInfo).length, next: next <= total ? next : null}
  }

  const normalize = text => text.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
  const aliases = new Map()
  for (const [id, pair] of Object.entries(needleDefault?.albums || {})) {
    const key = JSON.stringify(pair.map(normalize))
    aliases.set(key, aliases.has(key) ? null : id)
  }

  function albumId(card, title) {
    const titleLink = title.querySelector('a[href]') || title.closest('a[href]')
    const ids = new Set()
    for (const link of [titleLink, ...card.querySelectorAll('a[href*="/album/"]')]) {
      const id = link?.pathname.match(/\/album\/(\d+)(?:[-/.]|$)/i)?.[1]
      if (id) ids.add(id)
    }
    const dataId = card.dataset.albumId || card.querySelector('[data-album-id]')?.dataset.albumId
    if (/^\d+$/.test(dataId)) ids.add(dataId)
    for (const id of ids) if (scores[id] != null) return id
    if (owner === account) {
      const artist = card.querySelector('.artistTitle')?.textContent || ''
      const titleText = title.querySelector('a')?.textContent || title.firstChild?.textContent || ''
      const match = aliases.get(JSON.stringify([artist, titleText].map(normalize)))
      if (match) return match
    }
    return ids.values().next().value
  }

  function emptyState(empty) {
    const first = document.querySelector('.listSummaryRow')
    const message = document.querySelector('#needle-empty-' + source)
    if (!empty || !loaded || !first || !verified) {
      message?.remove()
      return
    }
    if (message) return
    const line = document.createElement('div')
    line.id = 'needle-empty-' + source
    line.className = 'needle-empty'
    line.textContent = 'Needle has no saved ratings for ' + account + '. '
    const link = document.createElement('a')
    link.href = '/user/' + encodeURIComponent(account) + '/ratings/'
    link.textContent = 'Open your ratings'
    link.target = '_blank'
    link.rel = 'noopener'
    line.append(link, ' to remember scores as you browse.')
    first.before(line)
  }

  function render() {
    if (!account) return
    const path = location.pathname.toLowerCase()
    const ownGrid = path.startsWith('/user/' + account + '/ratings/')
    const changes = {}
    const album = path.match(/^\/album\/(\d+)-[^/]+(?:\.php|\/?)$/)
    if (album && verified) {
      const score = readAlbumScore(account)
      const key = prefix(account) + album[1]
      if (score !== undefined && observed.get(document) !== key + ':' + score) {
        observed.set(document, key + ':' + score)
        changes[key] = scores[album[1]] = score
      }
    }
    if (ownGrid) recordPage(changes)
    const rows = []
    for (const card of document.querySelectorAll(cards)) {
      const anchor = card.querySelector('.albumTitle') || card.querySelector('h2')
      if (!anchor || anchor.closest(cards) !== card) continue
      const id = albumId(card, anchor)
      const live = verified ? readScore(card, ownGrid) : undefined
      const signature = account + ':' + id + ':' + live
      if (id && live !== undefined && observed.get(card) !== signature) {
        observed.set(card, signature)
        changes[prefix(account) + id] = scores[id] = live
      }
      rows.push([anchor, id])
    }
    // Don't mistake a missing library for a list full of unrated albums.
    const empty = !Object.keys(scores).length
    const partial = !imported && owner !== account && progress().next
    emptyState(empty && !ownGrid)
    for (const [anchor, id] of rows) {
      const value = scores[id]
      let badge = anchor.querySelector(badgeSelector)
      if (ownGrid || empty) {
        badge?.remove()
        continue
      }
      if (!badge) {
        badge = document.createElement('span')
        badge.dataset.needle = source
        anchor.append(badge)
      }
      const label = value == null ? '—' : String(value)
      const missing = partial ? ' · Partial history. Open Needle to load more ratings.' : ' · No saved rating'
      const hint = account + (value == null ? missing : ' · ' + value + ' out of 100')
      badge.className = value == null ? 'needle-rating unknown' : 'needle-rating'
      if (badge.textContent !== label) badge.textContent = label
      badge.title = hint
      badge.setAttribute('aria-label', hint)
    }
    if (Object.keys(changes).length) storage.set(changes).catch(() => {
      storageError = true
    })
  }

  // A personal snapshot can render immediately, even before storage responds.
  // Only learn scores when the active profile has actually been identified.
  let generation = 0
  async function refresh(force = false) {
    const detected = currentAccount()
    const user = detected || owner || ''
    if (!force && account === user && verified === Boolean(detected)) return render()
    const token = ++generation
    account = user
    imported = false
    pageInfo = {}
    verified = Boolean(detected)
    loaded = false
    emptyState(false)
    document.querySelectorAll(badgeSelector).forEach(el => el.remove())
    scores = owner === user ? {...needleDefault.scores} : {}
    render()
    if (!user) return
    try {
      const saved = await storage.get(null)
      if (token !== generation) return
      imported = Boolean(saved['needle-import:' + user])
      const key = prefix(user)
      for (const [name, score] of Object.entries(saved)) {
        if (name.startsWith(historyKey(user))) pageInfo[name.slice(historyKey(user).length)] = score
        if (name.startsWith(key) && validScore(score)) scores[name.slice(key.length)] = score
      }
    } catch {
      storageError = true
    }
    if (token !== generation) return
    loaded = true
    render()
  }

  storage.onChanged.addListener(changes => {
    if (!account) return
    const key = prefix(account)
    for (const [name, change] of Object.entries(changes)) {
      if (name === 'needle-import:' + account) imported = Boolean(change.newValue)
      if (name.startsWith(historyKey(account))) {
        const page = name.slice(historyKey(account).length)
        if (change.newValue) pageInfo[page] = change.newValue
        else delete pageInfo[page]
      }
      if (!name.startsWith(key)) continue
      const id = name.slice(key.length)
      const fallback = owner === account ? needleDefault.scores[id] : undefined
      if (validScore(change.newValue)) scores[id] = change.newValue
      else if (validScore(fallback)) scores[id] = fallback
      else delete scores[id]
    }
    render()
  })
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg !== 'status') return
    const scope = document.querySelector('.listSummaryRow') ? '.listSummaryRow ' : ''
    const badges = [...document.querySelectorAll(scope + badgeSelector)]
    reply({account, count: Object.keys(scores).length, storageError,
      shown: badges.filter(badge => !badge.classList.contains('unknown') && badge.getClientRects().length).length,
      personal: owner === account, imported, history: progress(), total: badges.length})
  })
  // A list restored from the back/forward cache can miss storage events.
  window.addEventListener('pageshow', event => {
    if (event.persisted) refresh(true)
  })
  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = null; refresh() }, 150)
  }
  for (const type of ['change', 'focusout']) {
    document.addEventListener(type, event => {
      if (event.target.matches?.('.ratingTextBox, .yourRatingContainer input')) schedule()
    }, true)
  }
  new MutationObserver(schedule).observe(document.body, {childList:true, subtree:true, characterData:true,
    attributes:true, attributeFilter:['data-my-rating','href','aria-valuenow','value']})
  refresh()
})()
