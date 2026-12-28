const input = document.querySelector('input')
const button = document.querySelector('button')
const statusLine = document.querySelector('[role=status]')
const drop = document.querySelector('#drop')

async function loadBackup(file) {
  if (!file || button.disabled) return
  button.disabled = true
  statusLine.textContent = 'Checking backup…'
  try {
    if (file.size > 5 * 1024 * 1024) throw Error('Choose a backup smaller than 5 MB.')
    const data = JSON.parse(await file.text())
    if (typeof data?.user !== 'string' || !/^[\w.-]{1,80}$/.test(data.user) ||
        !data.scores || typeof data.scores !== 'object' || Array.isArray(data.scores)) {
      throw Error('Choose a Needle backup containing a username and scores.')
    }
    const entries = Object.entries(data.scores)
    const valid = score => Number.isInteger(score) && score >= 0 && score <= 100
    if (!entries.length || entries.some(([id, score]) => !/^[1-9]\d*$/.test(id) || !valid(score))) {
      throw Error('The file must contain album IDs and whole-number scores from 0 to 100.')
    }
    const user = data.user.toLowerCase()
    const prefix = 'needle:' + user + ':'
    const saved = await chrome.storage.local.get(null)
    const updates = {}
    for (const [id, score] of entries) {
      if (!valid(saved[prefix + id])) updates[prefix + id] = score
    }
    const added = Object.keys(updates).length
    await chrome.storage.local.set({...updates, ['needle-import:' + user]: true})
    statusLine.textContent = user + ' · ' + added + ' added · ' + (entries.length - added) +
      ' already saved. Return to your AOTY list. If you just updated Needle, refresh the list once.'
  } catch (error) {
    statusLine.textContent = error instanceof SyntaxError ? 'Choose a valid JSON backup.' : error.message
  } finally {
    input.value = ''
    button.disabled = false
  }
}

button.onclick = () => input.click()
input.onchange = () => loadBackup(input.files[0])
document.ondragover = event => {
  event.preventDefault()
  drop.classList.toggle('active', drop.contains(event.target))
}
document.ondragleave = () => drop.classList.remove('active')
document.ondrop = event => {
  event.preventDefault()
  drop.classList.remove('active')
  if (drop.contains(event.target)) loadBackup(event.dataTransfer.files[0])
}
