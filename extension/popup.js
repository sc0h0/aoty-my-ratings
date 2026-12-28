async function statusText() {
  const [tab] = await chrome.tabs.query({active:true, currentWindow:true})
  const status = await chrome.tabs.sendMessage(tab.id, 'status')
  const {account, count, shown, storageError, total, personal} = status
  if (!account) return 'Couldn’t identify your AOTY account. Check that you’re signed in and reload the page.'
  if (!count) return 'No ratings stored for ' + account + '. This copy starts empty. Open your AOTY ratings pages to load the scores they show.'
  const info = [account, personal ? 'Personal copy' : 'Local copy', count + ' ratings']
  if (total) info.push(shown + ' of ' + total + ' shown')
  if (storageError) info.push('Storage unavailable')
  return info.join(' · ')
}
statusText().catch(() => 'Open an AOTY tab and refresh it to activate Needle.')
  .then(text => { document.querySelector('[role=status]').textContent = text })
