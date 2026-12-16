// Videos play only while on screen. A visitor's pause is respected, and reduced motion never autoplays.
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
let observer: IntersectionObserver | undefined

function setup(wrapper: HTMLElement) {
  const video = wrapper.querySelector('video')!
  const button = wrapper.querySelector('button')!
  const [play, pause] = ['play', 'pause'].map(name => button.querySelector<SVGPathElement>(`[data-icon="${name}"]`)!)

  const sync = () => {
    play.style.display = video.paused ? '' : 'none'
    pause.style.display = video.paused ? 'none' : ''
    button.setAttribute('aria-label', video.paused ? 'Play video' : 'Pause video')
  }
  video.controls = false
  video.muted = true
  button.hidden = false
  sync()
  video.addEventListener('play', sync)
  video.addEventListener('pause', sync)
  button.addEventListener('click', () => {
    wrapper.dataset.userPaused = String(!video.paused)
    if (video.paused) video.play()
    else video.pause()
  })
}

function init() {
  observer?.disconnect()
  observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      const wrapper = target as HTMLElement
      const video = wrapper.querySelector('video')!
      // without a poster the box would stay empty until played
      if (isIntersecting && !video.poster && video.preload === 'none') video.preload = 'metadata'
      if (!isIntersecting) video.pause()
      else if (!reduced.matches && wrapper.dataset.userPaused !== 'true') video.play().catch(() => {})
    }
  }, { threshold: 0.25 })

  for (const wrapper of document.querySelectorAll<HTMLElement>('[data-video]')) {
    setup(wrapper)
    observer.observe(wrapper)
  }
}

// draft preview has no ClientRouter, so astro:page-load never fires there
if (document.querySelector('meta[name="astro-view-transitions-enabled"]')) document.addEventListener('astro:page-load', init)
else init()
