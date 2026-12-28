// Only the service worker can access the session. A content script in a
// signed-in tab reads one public page at a time, using the tab's own origin.
const sites = chrome.runtime.getManifest().host_permissions
const privateWindow = chrome.extension.inIncognitoContext
const key = privateWindow ? 'incognitoLibrary' : 'library'
const siteTabs = () => chrome.tabs.query({url: sites}).then(tabs =>
  tabs.filter(tab => tab.incognito === privateWindow))
let library = null
let running = null
let preferredTab
let connections = 0

// v0.7 and earlier kept a persistent library. Discard it on upgrade, including
// when the unpacked extension is reloaded without an onInstalled event.
const ready = (async () => {
  library = (await chrome.storage.session.get(key))[key] || null
  if (!privateWindow) await chrome.storage.local.clear()
})()

function publish() {
  const snapshot = library
  const write = snapshot ? chrome.storage.session.set({[key]:snapshot}) : chrome.storage.session.remove(key)
  return write.then(async () => {
    const tabs = await siteTabs()
    if (library !== snapshot) return
    for (const tab of tabs) {
      chrome.tabs.sendMessage(tab.id, {type:'display', library:snapshot}).catch(() => {})
    }
  })
}

async function clearIfClosed() {
  await ready
  const current = library
  if (current && !(await siteTabs()).length && current === library) {
    library = null
    await publish()
  }
}
chrome.tabs.onRemoved.addListener(clearIfClosed)
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.status === 'complete' && !tab.url?.match(/^https:\/\/(www\.)?albumoftheyear\.org\//)) {
    clearIfClosed()
  }
})

async function readPage(current) {
  const tabs = await siteTabs()
  tabs.sort((a,b) => Number(b.id === preferredTab) - Number(a.id === preferredTab))
  for (const tab of tabs) {
    if (current !== library) return
    try {
      const result = await chrome.tabs.sendMessage(tab.id, {
        type:'readPage', user:current.user, page:current.page + 1
      })
      if (result) return result
    } catch {
      // The tab may have navigated. Only another signed-in tab can take over.
    }
  }
}

async function collect(current) {
  try {
    while (library === current && current.phase === 'loading') {
      if (current.page) await new Promise(resolve => setTimeout(resolve, 800))
      if (library !== current) return
      const before = connections
      const result = await readPage(current)
      if (library !== current) return
      if (!result) {
        // Between documents during navigation. The next page can resume.
        await clearIfClosed()
        // A replacement tab may have already connected while the old one
        // was being removed, before this loop yielded ownership.
        if (before !== connections) continue
        return
      }
      if (result.error) throw new Error(result.error)
      if (result.last > 500) throw new Error('This profile exceeds the 500-page request limit.')
      if (Object.keys(result.scores).some(id => id in current.scores)) {
        throw new Error('Ratings changed during loading. Refresh ratings to check again.')
      }
      Object.assign(current.scores, result.scores)
      current.skipped = (current.skipped || 0) + result.skipped
      current.last = Math.max(current.last, result.last)
      current.page++
      if (current.page >= current.last) {
        current.phase = current.skipped ? 'error' : 'ready'
        if (current.skipped) current.error = 'Unreadable album cards: ' + current.skipped + '. Other scores are shown.'
      }
      await publish()
    }
  } catch (error) {
    if (library !== current) return
    current.phase = 'error'
    current.error = 'Ratings page ' + (current.page + 1) + ' · ' + error.message
    await publish()
  } finally {
    if (running === current) running = null
  }
}

async function handle(msg, sender) {
  await ready
  const user = msg.user
  if (msg.type === 'logout') {
    if (library) {
      library = null
      await publish()
    }
    return
  }
  if (typeof user !== 'string' || !/^[a-z0-9_.-]{1,80}$/.test(user) || /^\.+$/.test(user)) return
  if (msg.type === 'observe') {
    if (library?.user !== user || !/^[1-9]\d*$/.test(msg.id) ||
        !Number.isInteger(msg.score) || msg.score < 0 || msg.score > 100) return
    // Live personal panels take precedence even if the matching ratings page
    // arrives later in the same scan.
    if ((library.live[msg.id] ?? library.scores[msg.id]) !== msg.score) {
      library.live[msg.id] = msg.score
      await publish()
    }
    return
  }
  if (msg.type !== 'open' && msg.type !== 'refresh') return
  connections++
  preferredTab = sender.tab.id
  if (library?.user !== user || (msg.type === 'refresh' && library.phase !== 'loading')) {
    library = {user, page:0, last:1, scores:{}, live:{}, phase:'loading'}
    await publish()
  }
  if (library?.user !== user) return
  if (library.phase === 'loading' && running !== library) {
    running = library
    collect(library)
  }
  return library
}

chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (!sender.tab || sender.frameId !== 0 || !/^https:\/\/(www\.)?albumoftheyear\.org\//.test(sender.url)) return
  handle(msg, sender).then(respond, () => respond({user:msg.user, phase:'error',
    error:'Chrome could not start the ratings session.', scores:{}, live:{}}))
  return true
})
