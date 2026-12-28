// AOTY floats the listen / like / save controls ahead of the name in some
// layouts. Read the personal field itself regardless of sibling text order.
function readAlbumScore(account) {
  if (!account) return
  const excluded = [
    '.albumCriticScoreBox', '.albumUserScoreBox', '.albumReviewRow', '.albumBlock',
    '.userReviewBlock', '.userRatingBlock', '.trackListTable', '.songRatings',
    '.reviewText', '.commentText', 'nav', '#nav', '#header'
  ].join(',')
  const panels = document.querySelectorAll(
    '.yourRatingContainer, .ratingBlock.yourOwn, .yourRating, .myRating'
  )
  for (const panel of panels) {
    if (panel.closest(excluded)) continue
    // A nested block must pass the owner check on its containing panel too.
    const scope = panel.closest('.yourRatingContainer') || panel
    const profile = scope.querySelector('a[href*="/user/"]')
    const user = profile?.pathname.match(/^\/user\/([^/]+)\//)?.[1]
      || scope.querySelector('.userName, .username')?.textContent.trim()
    if (user && user.toLowerCase() !== account.toLowerCase()) continue

    const fields = panel.querySelectorAll('.rating, [data-my-rating], .ratingTextBox, [aria-valuenow]')
    for (const field of fields.length ? fields : [panel]) {
      if (field.closest(excluded) || !field.getClientRects().length) continue
      // Don't record a partially typed score while the user edits the field.
      if (field.matches('input:focus, [contenteditable]:focus')) continue
      const raw = field.getAttribute('data-my-rating') ?? field.getAttribute('aria-valuenow')
        ?? field.value ?? field.textContent
      const match = String(raw).trim().match(/^(\d{1,3})(?:\s*\/\s*100)?$/)
      if (match && Number(match[1]) <= 100) return Number(match[1])
    }
  }
}
