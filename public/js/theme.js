;(function () {
  if (window.__gatherlyThemeInit) {
    // Already loaded - just re-apply labels if new buttons appeared
    if (typeof window.__gatherlyThemeApply === 'function') {
      window.__gatherlyThemeApply(
        document.documentElement.getAttribute('data-theme') || 'light'
      )
    }
    return
  }
  window.__gatherlyThemeInit = true

  var KEY = 'eventreg-theme'

  function getPreferred() {
    try {
      var stored = localStorage.getItem(KEY)
      if (stored === 'dark' || stored === 'light') return stored
    } catch (e) {}
    return 'light'
  }

  function apply(theme) {
    if (theme !== 'dark' && theme !== 'light') theme = 'light'
    document.documentElement.setAttribute('data-theme', theme)
    var buttons = document.querySelectorAll('[data-theme-toggle]')
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i]
      btn.setAttribute(
        'aria-label',
        theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
      )
      btn.setAttribute(
        'title',
        theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
      )
      btn.textContent = theme === 'dark' ? 'Light' : 'Dark'
    }
  }

  window.__gatherlyThemeApply = apply

  function toggle(e) {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    var current = document.documentElement.getAttribute('data-theme') || 'light'
    var next = current === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem(KEY, next)
    } catch (err) {}
    apply(next)
  }

  apply(getPreferred())

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-theme-toggle]') : null
    if (!btn) return
    toggle(e)
  })
})()
