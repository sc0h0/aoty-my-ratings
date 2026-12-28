async function statusText() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true})
  const status = await chrome.tabs.sendMessage(tab.id, 'status')
  const {account, count, shown, storageError, total, personal, imported, history} = status
  if (!account) return 'Sign in to AOTY and reload your list to see your ratings.'
  const info = [account, count + ' saved ratings']
  if (total) info.push(shown + ' of ' + total + ' shown')
  if (storageError) info.push('Storage unavailable')
  const details = document.querySelector('#details')
  if (personal || imported) {
    details.textContent = personal ? 'Personal copy' : 'Local backup loaded'
  } else if (history.next || !count) {
    details.textContent = history.next
      ? 'Partial history · ' + history.seen + ' of ' + history.total + ' ratings pages seen. Import a backup or visit more pages.'
      : 'Import a backup or open your ratings on AOTY.'
    const next = document.querySelector('#next')
    const page = history.next || 1
    next.textContent = page === 1 ? 'Open my ratings' : 'Open ratings page ' + page
    next.href = 'https://www.albumoftheyear.org/user/' + encodeURIComponent(account) + '/ratings/' + (page === 1 ? '' : page + '/')
    next.hidden = false
  } else {
    details.textContent = history.total ? 'All known ratings pages visited.' : 'History may be incomplete. Import a backup to fill gaps.'
  }
  return info.join(' · ')
}
statusText().catch(() => 'Open an AOTY tab and refresh it to activate Needle.')
  .then(text => { document.querySelector('[role=status]').textContent = text })
