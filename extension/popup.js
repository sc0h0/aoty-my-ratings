document.querySelector('#version').textContent = chrome.runtime.getManifest().version
const statusLine = document.querySelector('[role=status]')
const details = document.querySelector('#details')
const button = document.querySelector('button')
async function update(type = 'status') {
  button.disabled = true
  try {
    const [tab] = await chrome.tabs.query({active:true, currentWindow:true})
    const {user, phase, count, page, last, shown, total, error} = await chrome.tabs.sendMessage(tab.id, {type})
    if (!user || !phase) {
      statusLine.textContent = 'Sign in on AOTY and reload this tab.'
      details.textContent = ''
      button.hidden = true
      return
    }
    statusLine.textContent = user + ' · ' + count + ' ratings'
    button.hidden = false
    if (phase === 'loading') {
      details.textContent = 'Reading ratings page ' + Math.min(page + 1, last) + ' of ' + last + '…'
      setTimeout(() => update(), 650)
      return
    }
    details.textContent = error || (total ? shown + ' of ' + total + ' scores shown here.' : 'No album titles detected on this page.')
    button.disabled = false
  } catch {
    button.hidden = true
    details.textContent = ''
    statusLine.textContent = 'Open AOTY and reload the page to connect the extension.'
  }
}
button.onclick = () => update('refresh')
update()
