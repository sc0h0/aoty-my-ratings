(() => {
  const cards = '.listSummaryRow, .albumBlock, .albumListRow, .listItem'
  const nav = '#nav, #header, .navBlock, header, nav'
  const storage = chrome.storage.local
  const prefix = user => 'needle:' + user + ':'
  let account, scores = {}, timer, verified, storageError = false
  const observed = new WeakMap()

  function currentAccount() {
    const names = new Set()
    for (const section of document.querySelectorAll(nav)) {
      for (const a of section.querySelectorAll('a[href*="/user/"]')) {
        const name = a.pathname.match(/^\/user\/([\w.-]+)\/?$/)?.[1]
        if (name && a.origin === location.origin) names.add(name.toLowerCase())
      }
    }
    if (needleDefault) {
      const owner = needleDefault.user.toLowerCase()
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

  function albumScore() {
    // Only consider a compact block headed by the current user's name.
    for (const name of document.querySelectorAll('a[href*="/user/"], .userName, .username, .userRatingName, strong, b, div, span')) {
      if (name.closest(nav) || name.textContent.trim().toLowerCase() !== account) continue
      let block = name.parentElement
      for (let depth = 0; block && depth < 5; depth++, block = block.parentElement) {
        const text = block.innerText?.trim().toLowerCase() || ''
        if (text.length > 350 || !text.startsWith(account)) break
        const match = text.slice(account.length).match(/^\s*(\d{1,3})(?=\s|$|\/100)/)
        if (match && Number(match[1]) <= 100 &&
            (block.querySelector('.rating, .ratingBar, .ratingBlock, [data-my-rating]') ||
             /\b(listened|save|add a review)\b/.test(text))) return Number(match[1])
      }
    }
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
    if (needleDefault?.user.toLowerCase() === account) {
      const artist = card.querySelector('.artistTitle')?.textContent || ''
      const titleText = title.querySelector('a')?.textContent || title.firstChild?.textContent || ''
      const match = aliases.get(JSON.stringify([artist, titleText].map(normalize)))
      if (match) return match
    }
    return ids.values().next().value
  }

  function render() {
    if (!account) return
    const path = location.pathname.toLowerCase()
    const ownGrid = path.startsWith('/user/' + account + '/ratings/')
    const changes = {}
    const album = path.match(/^\/album\/(\d+)-[^/]+(?:\.php|\/?)$/)
    if (album && verified) {
      const score = albumScore()
      const key = prefix(account) + album[1]
      if (score !== undefined && observed.get(document) !== key + ':' + score) {
        observed.set(document, key + ':' + score)
        changes[key] = scores[album[1]] = score
      }
    }
    for (const card of document.querySelectorAll(cards)) {
      const anchor = card.querySelector('.albumTitle') || card.querySelector('h2')
      if (!anchor || anchor.closest(cards) !== card) continue
      const id = albumId(card, anchor)
      let badge = anchor.querySelector('.needle-score')
      const live = verified ? readScore(card, ownGrid) : undefined
      const signature = account + ':' + id + ':' + live
      if (id && live !== undefined && observed.get(card) !== signature) {
        observed.set(card, signature)
        changes[prefix(account) + id] = scores[id] = live
      }
      const value = scores[id]
      if (ownGrid) {
        badge?.remove()
        continue
      }
      if (!badge) {
        badge = document.createElement('span')
        anchor.append(badge)
      }
      const label = value == null ? '—' : String(value)
      const hint = account + (value == null ? ' · No saved rating' : ' · ' + value + ' out of 100')
      badge.className = value == null ? 'needle-score unknown' : 'needle-score'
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
  async function refresh() {
    const detected = currentAccount()
    const user = detected || needleDefault?.user.toLowerCase() || ''
    if (account === user && verified === Boolean(detected)) return render()
    const token = ++generation
    account = user
    verified = Boolean(detected)
    document.querySelectorAll('.needle-score').forEach(el => el.remove())
    scores = needleDefault?.user.toLowerCase() === user ? {...needleDefault.scores} : {}
    render()
    if (!user) return
    try {
      const saved = await storage.get(null)
      if (token !== generation) return
      const key = prefix(user)
      for (const [name, score] of Object.entries(saved)) {
        if (name.startsWith(key)) scores[name.slice(key.length)] = score
      }
    } catch {
      storageError = true
    }
    render()
  }

  storage.onChanged.addListener(changes => {
    if (!account) return
    const key = prefix(account)
    for (const [name, change] of Object.entries(changes)) {
      if (name.startsWith(key)) scores[name.slice(key.length)] = change.newValue
    }
    render()
  })
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (msg === 'status') reply({account, count: Object.keys(scores).length,
      storageError, shown: document.querySelectorAll('.needle-score:not(.unknown)').length})
  })
  new MutationObserver(() => {
    if (!timer) timer = setTimeout(() => { timer = null; refresh() }, 150)
  }).observe(document.body, {childList:true, subtree:true, characterData:true,
    attributes:true, attributeFilter:['data-my-rating','href']})
  refresh()
})()
