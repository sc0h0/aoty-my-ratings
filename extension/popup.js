async function statusText() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true})
  const {account, count, shown} = await chrome.tabs.sendMessage(tab.id, 'status')
  if (!account) return 'Couldn’t identify your AOTY account. Check that you’re signed in and reload the page.'
  return account + ' · ' + count + ' known ratings · ' + shown + ' badges on this page'
}
statusText().catch(() => 'Open an AOTY tab and refresh it to activate Needle.')
  .then(text => { document.querySelector('[role=status]').textContent = text })
