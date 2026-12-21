import { getMonitoring } from './monitoring-service.js'
import { getReleases, releaseKey, filterReleases, affectedDevices } from './firmware-service.js'
import { loadBookmarks, toggleBookmark } from './bookmarks.js'

function element(tag, text = '', className = '') {
  const node = document.createElement(tag)
  node.textContent = text
  node.className = className
  return node
}

export async function mountFirmware(panel) {
  panel.innerHTML = `
    <div class="bar"><h1>Meraki Firmware Changelog</h1><span class="demo">Simulated data</span></div>
    <p>Fictional releases, advisories and verification dates. Announcement status does not confirm current availability.</p>
    <div class="release-tools">
      <input type="search" placeholder="Search version, keyword or bug ID" aria-label="Search firmware">
      <select aria-label="Product family"><option value="">All families</option><option>MX</option><option>MS</option><option>MR</option><option>Catalyst</option></select>
      <label><input type="checkbox"> Bookmarked only</label>
    </div>
    <div role="alert"></div>
    <div role="status">Loading simulated releases…</div>
    <div class="releases"></div>`
  const find = selector => panel.querySelector(selector)
  const savedOnly = find('[type=checkbox]')
  const warning = find('[role=alert]')
  let saved = new Set()
  try {
    saved = loadBookmarks(window.localStorage)
  } catch {
    warning.textContent = 'Could not read saved bookmarks on this browser.'
  }

  let records, devices
  try {
    records = await getReleases()
    // Installed versions and identities are the same in every scenario.
    devices = (await getMonitoring('Healthy')).devices
  } catch {
    warning.textContent = 'Could not load simulated release or inventory data.'
    find('[role=status]').textContent = ''
    return
  }

  function bookmark(key) {
    const button = element('button', '', 'save-release')
    button.setAttribute('aria-label', 'Bookmark ' + key)
    function update() {
      button.setAttribute('aria-pressed', String(saved.has(key)))
      button.textContent = saved.has(key) ? '★ Saved' : '☆ Save'
    }
    update()
    button.onclick = () => {
      try {
        saved = toggleBookmark(window.localStorage, saved, key)
        warning.textContent = ''
        update()
        if (savedOnly.checked) {
          render()
          savedOnly.focus()
        }
      } catch {
        warning.textContent = 'Could not save bookmarks. Check browser storage permissions and space.'
      }
    }
    return button
  }

  function bugNote(family, bug) {
    const note = element('div')
    const heading = element('div', '', 'bar')
    heading.append(element('b', bug.id), bookmark(bug.id))
    const matches = affectedDevices(devices, family, bug)
    const details = element('details')
    details.append(element('summary', `${matches.length} potentially affected devices`),
      element('small', `Matches ${family} firmware ${bug.affectedVersions.join(', ')} in the simulated inventory.`))
    const list = element('ul')
    for (const device of matches) {
      list.append(element('li', `${device.name} · ${device.site} · ${device.firmware}`))
    }
    if (matches.length) details.append(list)
    note.append(heading, element('p', bug.text), details)
    return note
  }

  function card(r) {
    const section = element('section')
    const header = element('div', '', 'bar')
    header.append(element('h2', releaseKey(r)), element('span', r.announcementStatus + ' at announcement', 'demo'),
      bookmark(releaseKey(r)))
    section.append(header, element('p', `Released ${r.date} · Current availability unknown`))
    const grid = element('div', '', 'notes-grid')
    for (const [title, items] of [['Bug fixes', r.fixes], ['New features', r.features],
      ['Known issues', r.issues], ['Security advisories', r.security]]) {
      const block = element('div')
      block.append(element('h3', title))
      for (const item of items) {
        block.append(typeof item === 'string' ? element('p', item) : bugNote(r.family, item))
      }
      grid.append(block)
    }
    const footer = element('footer', '', 'bar')
    const link = element('a', 'Simulated source ↗')
    link.href = r.source
    link.target = '_blank'
    link.rel = 'noopener'
    footer.append(link, element('span', 'Last verified (simulated) ' + new Date(r.verifiedAt).toUTCString()))
    section.append(grid, footer)
    return section
  }

  function render() {
    const results = filterReleases(records, find('select').value, find('[type=search]').value,
      savedOnly.checked ? saved : null)
    find('[role=status]').textContent = results.length
      ? results.length + (results.length === 1 ? ' release' : ' releases')
      : 'No releases match your filters.'
    find('.releases').replaceChildren(...results.map(card))
  }
  find('.release-tools').oninput = render
  render()
}
