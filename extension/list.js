let library
const selector = '.listSummaryRow, .albumBlock, .albumListRow, .listItem'
function render() {
  for (const card of document.querySelectorAll(selector)) {
    const link = card.querySelector('a[href*="/album/"]')
    const id = link?.pathname.match(/^\/album\/(\d+)-/)?.[1]
    const anchor = card.querySelector('.summaryPoints') || card.querySelector('.albumTitle')
    if (!id || !anchor || anchor.closest(selector) !== card) continue
    const score = library?.scores[id]
    const label = score == null ? (library?.complete === false || !library ? 'Add my rating' : 'No saved rating') : 'My rating · ' + score + '/100'
    let badge = card.querySelector('.needle-score')
    if (badge?.textContent === label && badge.dataset.album === id) continue
    if (!badge) {
      badge = document.createElement('button')
      badge.type = 'button'
      badge.addEventListener('click', editScore)
      ;(anchor.closest('a') || anchor).after(badge)
    }
    badge.className = 'needle-score' + (score == null ? ' empty' : '')
    badge.dataset.album = id
    badge.title = 'Edit local rating · Does not change AOTY'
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
  render()
  observer.observe(document.body, {childList:true, subtree:true})
}

async function editScore(event) {
  if (!event.isTrusted) return
  event.preventDefault()
  event.stopPropagation()
  const id = event.currentTarget.dataset.album
  const raw = prompt('Local rating (0–100). Leave blank to remove. This only changes Needle.', library?.scores[id] ?? '')
  if (raw === null) return
  const value = raw.trim()
  if (value && (!/^\d{1,3}$/.test(value) || Number(value) > 100)) {
    alert('Enter a whole number from 0 to 100.')
    return
  }
  const {library: saved = needleDefault} = await chrome.storage.local.get('library')
  const scores = {...saved?.scores}
  if (value) scores[id] = Number(value)
  else delete scores[id]
  await chrome.storage.local.set({library:{
    user: saved?.user || '', scores, complete: saved ? saved.complete !== false : false, time: Date.now()
  }})
}

chrome.storage.local.get('library').then(({library = needleDefault}) => update(library))
chrome.storage.local.onChanged.addListener(changes => {
  if (changes.library) update(changes.library.newValue)
})
