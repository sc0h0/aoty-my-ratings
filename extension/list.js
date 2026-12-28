let library
const selector = '.listSummaryRow, .albumBlock, .albumListRow, .listItem'
function render() {
  for (const card of document.querySelectorAll(selector)) {
    const link = card.querySelector('a[href*="/album/"]')
    const id = link?.pathname.match(/^\/album\/(\d+)-/)?.[1]
    const anchor = card.querySelector('.summaryPoints, .albumTitle')
    if (!id || !anchor || anchor.closest(selector) !== card) continue
    const score = library.scores[id]
    const label = score == null ? 'Not rated' : 'My rating · ' + score + '/100'
    let badge = card.querySelector('.needle-score')
    if (badge?.textContent === label) continue
    if (!badge) {
      badge = document.createElement('span')
      ;(anchor.closest('a') || anchor).after(badge)
    }
    badge.className = 'needle-score' + (score == null ? ' empty' : '')
    badge.title = library.user + ' · Synced ' + new Date(library.time).toLocaleString()
    badge.textContent = label
  }
}

let timer
const observer = new MutationObserver(records => {
  if (records.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && !n.matches('.needle-score')))) {
    clearTimeout(timer)
    timer = setTimeout(render, 150)
  }
})
function update(value) {
  clearTimeout(timer)
  observer.disconnect()
  document.querySelectorAll('.needle-score').forEach(el => el.remove())
  library = value
  if (library) {
    render()
    observer.observe(document.body, {childList:true, subtree:true})
  }
}
chrome.storage.local.get('library').then(result => update(result.library))
chrome.storage.local.onChanged.addListener(changes => {
  if (changes.library) update(changes.library.newValue)
})
