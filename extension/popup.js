async function statusText() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true})
  const {account, count, shown, storageError} = await chrome.tabs.sendMessage(tab.id, 'status')
  if (!account) return 'Couldn’t identify your AOTY account. Check that you’re signed in and reload the page.'
  return account + ' · ' + count + ' known ratings · ' + shown + ' scores shown' + (storageError ? ' · Storage unavailable' : '')
}
statusText().catch(() => 'Open an AOTY tab and refresh it to activate Needle.')
  .then(text => { document.querySelector('[role=status]').textContent = text })
