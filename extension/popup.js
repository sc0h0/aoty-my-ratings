const form = document.querySelector('form')
const input = document.querySelector('input')
const statusBox = document.querySelector('[role=status]')
const clearButton = document.querySelector('#clear')
const storage = chrome.storage.local

async function showSaved() {
  const {library = needleDefault} = await storage.get('library')
  input.value = library?.user || ''
  clearButton.hidden = !library
  statusBox.textContent = library
    ? Object.keys(library.scores).length + ' ratings · ' + new Date(library.time).toLocaleString()
    : 'No scores loaded. Click a badge on an AOTY list to add a local score.'
}
showSaved()
clearButton.onclick = async () => {
  await storage.set({library:null})
  await showSaved()
}

async function sync(user) {
  const root = 'https://www.albumoftheyear.org/user/' + encodeURIComponent(user) + '/ratings/'
  const scores = {}
  let last = 1
  for (let page = 1; page <= last; page++) {
    statusBox.textContent = 'Reading page ' + page + ' of ' + last + '… Keep this popup open.'
    if (page > 1) await new Promise(resolve => setTimeout(resolve, 700))
    const response = await fetch(root + (page === 1 ? '' : page + '/'), {
      credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(20000)
    })
    if (!response.ok) throw Error('AOTY returned ' + response.status + '. Check the username or try later.')
    // Template contents remain inert, including album images and scripts.
    const template = document.createElement('template')
    template.innerHTML = await response.text()
    const doc = template.content
    const cards = doc.querySelectorAll('#albumOutput .albumBlock')
    const current = doc.querySelector('.pageSelectSmall.current')
    if (!cards.length || Number(current?.textContent ?? 1) !== page ||
        !doc.querySelector('title')?.textContent.toLowerCase().startsWith(user.toLowerCase() + "'s album ratings")) {
      throw Error('No readable ratings. Check the public profile and try again.')
    }
    for (const link of doc.querySelectorAll('.pageSelectRow a[href]')) {
      const url = new URL(link.getAttribute('href'), root)
      if (!url.href.toLowerCase().startsWith(root.toLowerCase())) continue
      const n = url.href.slice(root.length).match(/^(\d+)\/?$/)
      if (n) last = Math.max(last, Number(n[1]))
    }
    if (last > 500) throw Error('This version supports up to 500 pages.')
    for (const card of cards) {
      const id = card.querySelector('a[href*="/album/"]')?.getAttribute('href').match(/\/album\/(\d+)-/)?.[1]
      const score = card.querySelector('.ratingBlock .rating')?.textContent.trim()
      if (!id || id in scores || !/^\d{1,3}$/.test(score) || Number(score) > 100)
        throw Error('Ratings changed or could not be read. Try syncing again.')
      scores[id] = Number(score)
    }
  }
  await storage.set({library:{user,scores,time:Date.now()}})
}

form.onsubmit = async event => {
  event.preventDefault()
  const user = input.value.trim().replace(/^@/, '')
  if (!/^[\w.-]+$/.test(user) || /^\.+$/.test(user)) {
    statusBox.textContent = 'Enter just your AOTY username.'
    return
  }
  const controls = document.querySelectorAll('button,input')
  controls.forEach(el => el.disabled = true)
  try {
    await sync(user)
    await showSaved()
  } catch (error) {
    await showSaved()
    statusBox.textContent = error.message + ' Saved ratings are unchanged.'
  } finally {
    controls.forEach(el => el.disabled = false)
  }
}
