'use strict'

const screenshots = Array.from(document.querySelectorAll('.toolbar nav a'))
const image = document.getElementById('preview')
const description = document.getElementById('description')
const viewer = document.getElementById('viewer')
const large = document.getElementById('large')
const zoom = document.getElementById('zoom')
const screenLink = document.getElementById('screen')
const regularClick = e => !e.altKey && !e.metaKey && !e.shiftKey && !e.ctrlKey && e.button === 0

const track = screenshots[0].parentElement
const indicator = document.createElement('span')
indicator.className = 'tab-line'
indicator.setAttribute('aria-hidden', 'true')
track.append(indicator)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
let selected = screenshots.find(tab => tab.hasAttribute('aria-current')) || screenshots[0]
let revision = 0
const preload = new Map()
function load(tab) {
  if (!preload.has(tab)) {
    const picture = new Image()
    picture.src = tab.href
    preload.set(tab, picture)
  }
  return preload.get(tab)
}
function position() {
  const left = selected.offsetLeft
  indicator.style.width = selected.offsetWidth + 'px'
  indicator.style.transform = 'translateX(' + left + 'px)'
  if (left < track.scrollLeft || left + selected.offsetWidth > track.scrollLeft + track.clientWidth) {
    track.scrollTo({left:left + (selected.offsetWidth - track.clientWidth) / 2, behavior:motion.matches ? 'instant' : 'smooth'})
  }
}
new ResizeObserver(position).observe(track)
document.fonts.ready.then(position)
track.setAttribute('role', 'tablist')
screenLink.setAttribute('role','tabpanel')
screenLink.setAttribute('aria-describedby','description')
function select(screenshot) {
  if (screenshot === selected && revision) { position(); return }
  selected = screenshot
  const current = ++revision
  for (const tab of screenshots) {
    const active = tab === screenshot
    tab.setAttribute('aria-selected', String(active))
    tab.tabIndex = active ? 0 : -1
  }
  screenLink.setAttribute('aria-labelledby',screenshot.id)
  position()
  if (!motion.matches && revision > 1) {
    const old = image.cloneNode()
    old.removeAttribute('id')
    old.alt = ''
    old.className = 'outgoing'
    screenLink.querySelector('.outgoing')?.remove()
    screenLink.append(old)
    const finish = () => {
      if (current !== revision) return old.remove()
      const fade = old.animate([{opacity:1},{opacity:0}], {duration:170,easing:'ease-out',fill:'forwards'})
      fade.onfinish = () => old.remove()
    }
    load(screenshot).decode().then(finish, () => old.remove())
  }
  for (const option of screenshots) option.removeAttribute('aria-current')
  screenshot.setAttribute('aria-current', 'true')
  image.src = zoom.href = screenLink.href = screenshot.href
  image.alt = screenshot.dataset.alt
  description.textContent = screenshot.dataset.caption
  document.getElementById('edition').textContent = screenshot.dataset.edition || 'Tidepool Plus'
}

for (const link of document.querySelectorAll('[data-preview]')) {
  link.addEventListener('click', event => {
    const item = screenshots.find(option => option.getAttribute('href') === link.dataset.preview)
    if (regularClick(event) && item) select(item)
  })
}

screenshots.forEach((option, index) => {
  option.id = 'shot-' + index
  option.setAttribute('role','tab')
  option.setAttribute('aria-controls','screen')
  option.addEventListener('pointerenter',()=>load(option),{once:true})
  option.addEventListener('click', event => {
    if (!regularClick(event)) return
    event.preventDefault()
    select(option)
  })
  option.addEventListener('keydown', event => {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!offset && !['Home','End',' '].includes(event.key)) return
    event.preventDefault()
    const next = event.key==='Home'?screenshots[0]:event.key==='End'?screenshots.at(-1):screenshots[(index + offset + screenshots.length) % screenshots.length]
    next.focus({preventScroll:true})
    select(next)
  })
})

select(selected)
new IntersectionObserver(([entry], observer) => {
  if (entry.isIntersecting) {
    screenshots.forEach(load)
    observer.disconnect()
  }
}, {rootMargin:'250px'}).observe(track)
for (const anchor of [zoom, screenLink]) {
  anchor.addEventListener('click', event => {
    if (!regularClick(event) || typeof viewer.showModal !== 'function') return
    event.preventDefault()
    large.src = image.src
    large.alt = image.alt
    viewer.showModal()
    viewer.scrollLeft = viewer.scrollTop = 0
  })
}

viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close()
})
