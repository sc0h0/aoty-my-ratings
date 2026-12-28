// Parse only the requested user's unfiltered album ratings. Never attach these
// nodes to the page or follow URLs from the returned HTML.
function parseRatings(html, user, page) {
  if (typeof html !== 'string' || typeof user !== 'string' || !/^[\w.-]+$/.test(user) ||
      !Number.isSafeInteger(page) || page < 1) {
    throw new Error('Invalid ratings page request.')
  }

  // Template contents stay inert, including scripts, images and iframes.
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content
  const title = [...root.querySelectorAll('title')].filter(el => el instanceof HTMLTitleElement)
  const heading = title[0]?.textContent.trim().toLowerCase().replace(/’/g, "'")
    .replace(/^\(\d+\)\s*/, '').replace(/\s+/g, ' ')
  if (heading?.startsWith('just a moment') || root.querySelector('#challenge-form')) {
    throw new Error('AOTY requested browser verification. Loading stopped.')
  }
  const account = user.toLowerCase()
  if (title.length !== 1 ||
      ![account + "'s album ratings", account + "'s album ratings - album of the year"]
        .includes(heading)) {
    throw new Error('AOTY did not return the requested account’s album ratings.')
  }

  let last = page
  const pagers = root.querySelectorAll('.pageSelectRow')
  if (!pagers.length && page !== 1) {
    throw new Error('Unexpected ratings pagination.')
  }
  for (const pager of pagers) {
    const current = pager.querySelectorAll('.pageSelectSmall.current')
    const links = pager.querySelectorAll('a')
    if (current.length !== 1 || current[0].textContent.trim() !== String(page) || !links.length) {
      throw new Error('AOTY returned an unexpected ratings page.')
    }
    for (const link of links) {
      const href = link.getAttribute('href') || ''
      const match = href.match(/^(?:https:\/\/(?:www\.)?albumoftheyear\.org)?\/user\/([\w.-]+)\/ratings\/(?:([1-9]\d*)\/?)?$/i)
      const n = Number(match?.[2] || 1)
      // The same pager can appear above and below the grid. Arrow links
      // need no numeric label, but the URL must still be for this profile.
      const label = link.textContent.trim()
      if (!match || match[1].toLowerCase() !== account || !Number.isSafeInteger(n) ||
          n === page || (/^\d+$/.test(label) && label !== String(n))) {
        throw new Error('Invalid ratings page link.')
      }
      last = Math.max(last, n)
    }
  }

  const scores = {}
  let skipped = 0
  const cards = root.querySelectorAll('#albumOutput .albumBlock')
  if (root.querySelectorAll('#albumOutput').length !== 1 || !cards.length) {
    throw new Error('No album ratings found.')
  }
  for (const card of cards) {
    const ids = new Set()
    for (const link of card.querySelectorAll('a[href*="/album/"]')) {
      const match = link.getAttribute('href').match(/^(?:https:\/\/(?:www\.)?albumoftheyear\.org)?\/album\/([1-9]\d*)(?:[-/.]|$)/i)
      if (!match) {
        ids.clear()
        break
      }
      ids.add(match[1])
    }
    const [id] = ids
    const fields = card.querySelectorAll('.ratingBlock .rating')
    const score = fields[0]?.textContent.trim()
    if (ids.size !== 1 || id in scores || fields.length !== 1 || !/^(?:100|[1-9]?\d)$/.test(score)) {
      skipped++
      continue
    }
    scores[id] = Number(score)
  }
  if (skipped === cards.length) throw new Error('Could not read any album scores on this page.')
  return {scores, last, skipped}
}
