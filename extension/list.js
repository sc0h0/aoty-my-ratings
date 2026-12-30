(() => {
  const selector = '.needle-rating-live'
  const rowSelector = '.needle-rating-row'
  let user, state, request, timer, observed
  const validName = /^[a-z0-9_.-]{1,80}$/i

  function currentAccount() {
    // Only trust the navigation identity. A profile being viewed can belong
    // to someone other than the person signed in.
    const names = new Set()
    for (const link of document.querySelectorAll(
      '#nav a[href*="/user/"], #header a[href*="/user/"], .navBlock.profile a[href*="/user/"], ' +
      '.navBlock.profileMobile a[href*="/user/"], .mobileProfile[href], .mobileProfile a[href*="/user/"]'
    )) {
      if (!/^(www\.)?albumoftheyear\.org$/.test(link.hostname)) continue
      const name = link.pathname.match(/^\/user\/([\w.-]+)\/?$/i)?.[1]
      if (name) names.add(name.toLowerCase())
    }
    if (names.size) return names.size === 1 ? [...names][0] : ''
    for (const el of document.querySelectorAll('.navBlock.profile .userName, .navBlock.profileMobile .userName')) {
      const name = el.innerText.trim()
      if (validName.test(name)) names.add(name.toLowerCase())
    }
    if (names.size === 1) return [...names][0]
    return ''
  }

  async function readPage(name, page) {
    if (name !== user || name !== currentAccount() || !Number.isSafeInteger(page) || page < 1) return
    const root = '/user/' + encodeURIComponent(name) + '/ratings/'
    const controller = new AbortController()
    request?.abort()
    request = controller
    const timeout = setTimeout(() => controller.abort(), 20000)
    try {
      const response = await fetch(location.origin + root + (page === 1 ? '' : page + '/'), {
        cache:'no-store', mode:'same-origin', credentials:'same-origin', redirect:'error',
        referrerPolicy:'same-origin', signal:controller.signal
      })
      if (response.status === 429) return {error:'AOTY rate limit (HTTP 429). Wait before refreshing.'}
      if (response.status === 403 || response.status === 401) {
        return {error:'AOTY denied access (HTTP ' + response.status + '). Check your AOTY session.'}
      }
      if (!response.ok) return {error:'AOTY returned HTTP ' + response.status + '. Loading stopped.'}
      const html = await response.text()
      if (user !== name || request !== controller || currentAccount() !== name) return
      try {
        return parseRatings(html, name, page)
      } catch (error) {
        return {error:error.message}
      }
    } catch {
      if (request === controller) return {error:controller.signal.aborted
        ? 'AOTY took more than 20 seconds to respond.'
        : 'The ratings request failed or was redirected. Check your connection and AOTY session.'}
    } finally {
      clearTimeout(timeout)
      if (request === controller) request = null
    }
  }

  function discard() {
    const pending = request
    request = null
    pending?.abort()
    state = null
    observed = undefined
    document.querySelectorAll(rowSelector).forEach(el => el.remove())
  }

  function display(next) {
    if (!user) return
    if (!next || next.user !== user) {
      discard()
      return
    }
    state = next
    render()
  }

  function render() {
    if (!user || !state) return
    const albumId = location.pathname.match(/^\/album\/(\d+)-[^/]+\/?$/i)?.[1]
    const ownGrid = location.pathname.toLowerCase().startsWith('/user/' + user + '/ratings/')
    const personal = albumId ? readAlbumScore(user) : undefined
    if (!state.starting && personal !== undefined && personal !== observed) {
      observed = personal
      chrome.runtime.sendMessage({type:'observe', user, id:albumId, score:personal}).catch(() => {})
    }

    const stale = new Set(document.querySelectorAll(rowSelector))
    for (const {anchor, id, card} of needleTargets()) {
      if (ownGrid && card.closest('#albumOutput')) continue
      const value = (id === albumId ? personal : undefined) ?? state.live[id] ?? state.scores[id]
      const known = value !== undefined
      const pending = state.phase === 'loading'
      const failed = state.phase === 'error'
      const label = known ? String(value) : pending ? '…' : failed ? '?' : '—'
      const description = known ? value + ' out of 100' : pending ? 'Checking your ratings…'
        : failed ? state.error : 'No rating found'
      // AOTY truncates the title (sometimes its enclosing link) to one line.
      // Keep the score in normal flow outside that clipping box.
      const link = anchor.closest('a')
      const after = link && link.textContent.trim() === anchor.textContent.trim() ? link : anchor
      let row = after.nextElementSibling
      if (!row?.matches(rowSelector)) {
        row = document.createElement('span')
        row.className = 'needle-rating-row'
        after.after(row)
      }
      stale.delete(row)
      let badge = row.firstElementChild
      if (!badge) {
        badge = document.createElement('span')
        row.append(badge)
      }
      badge.className = 'needle-rating-live' + (known ? '' : ' unknown')
      if (badge.textContent !== label) badge.textContent = label
      badge.title = user + ' · ' + description
      badge.setAttribute('aria-label', badge.title)
    }
    stale.forEach(el => el.remove())
  }

  async function connect(force = false, reload = false) {
    const name = currentAccount()
    if (!force && user === name) return render()
    const previous = user
    user = name
    discard()
    if (!user) {
      if (previous || document.querySelector('#nav .signIn, #header .mobileSignIn')) {
        chrome.runtime.sendMessage({type:'logout'}).catch(() => {})
      }
      return
    }
    state = {user, starting:true, scores:{}, live:{}, phase:'loading', page:0, last:1}
    render()
    try {
      const next = await chrome.runtime.sendMessage({type:reload ? 'refresh' : 'open', user})
      if (name === user && state && next && (next.page ?? 0) >= state.page) display(next)
    } catch {
      if (name === user && state) {
        state.phase = 'error'
        state.error = 'Reload this tab to reconnect the extension.'
        render()
      }
    }
  }

  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (msg.type === 'readPage') {
      readPage(msg.user, msg.page).then(respond)
      return true
    }
    if (msg.type === 'display') {
      if (user === currentAccount()) display(msg.library)
      else connect()
    }
    if (msg.type === 'refresh') connect(true, true)
    if (msg.type === 'status' || msg.type === 'refresh') {
      const scope = document.querySelector('.listSummaryRow') ? '.listSummaryRow ' : ''
      const badges = [...document.querySelectorAll(scope + selector)]
      respond({user, phase:state?.phase, page:state?.page, last:state?.last,
        error:state?.error, count:Object.keys({...state?.scores, ...state?.live}).length,
        shown:badges.filter(b => !b.classList.contains('unknown')).length, total:badges.length})
    }
  })

  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = null; connect() }, 120)
  }
  for (const type of ['change', 'focusout']) {
    document.addEventListener(type, event => {
      if (event.target.matches?.('.ratingTextBox, .yourRatingContainer input')) schedule()
    }, true)
  }
  const observer = new MutationObserver(schedule)
  function start() {
    observer.observe(document.body, {childList:true, subtree:true, characterData:true,
      attributes:true, attributeFilter:['data-my-rating','href','aria-valuenow','value']})
    connect(true)
  }
  window.addEventListener('pagehide', () => {
    observer.disconnect()
    clearTimeout(timer)
    timer = null
    discard()
  })
  window.addEventListener('pageshow', event => { if (event.persisted) start() })
  start()
})()
