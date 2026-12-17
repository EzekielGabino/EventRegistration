;(function () {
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
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')
      btn.setAttribute('title', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode')
      btn.textContent = theme === 'dark' ? 'Light' : 'Dark'
    }
  }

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

  function bindButtons() {
    var buttons = document.querySelectorAll('[data-theme-toggle]')
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', toggle)
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindButtons)
  } else {
    bindButtons()
  }
})()
