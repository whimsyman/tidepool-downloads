'use strict'

const screenshots = Array.from(document.querySelectorAll('.toolbar nav a'))
const image = document.getElementById('preview')
const description = document.getElementById('description')
const viewer = document.getElementById('viewer')
const large = document.getElementById('large')
const zoom = document.getElementById('zoom')
const screenLink = document.getElementById('screen')
const regularClick = e => !e.altKey && !e.metaKey && !e.shiftKey && !e.ctrlKey && e.button === 0

function select(screenshot) {
  for (const option of screenshots) option.removeAttribute('aria-current')
  screenshot.setAttribute('aria-current', 'true')
  image.src = zoom.href = screenLink.href = screenshot.href
  image.alt = screenshot.dataset.alt
  description.textContent = screenshot.dataset.caption
}

screenshots.forEach((option, index) => {
  option.addEventListener('click', event => {
    if (!regularClick(event)) return
    event.preventDefault()
    select(option)
  })
  option.addEventListener('keydown', event => {
    const offset = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!offset) return
    event.preventDefault()
    const next = screenshots[(index + offset + screenshots.length) % screenshots.length]
    next.focus()
    select(next)
  })
})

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
