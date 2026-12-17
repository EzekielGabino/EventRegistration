;(function () {
  function finishLogout() {
    try {
      if (window.App && App.clearSession) App.clearSession()
      else {
        localStorage.removeItem('token')
        localStorage.removeItem('user')
      }
    } catch (err) {}
    window.location.href = '/login'
  }

  function doLogout(e) {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    var ok = true
    try {
      ok = window.confirm('Log out of Gatherly?')
    } catch (err) {
      ok = true
    }
    if (!ok) return

    // Clear httpOnly cookie on server, then local session
    var headers = { 'Content-Type': 'application/json' }
    try {
      var token = localStorage.getItem('token')
      if (token) headers.Authorization = 'Bearer ' + token
    } catch (e) {}

    fetch('/api/auth/logout', {
      method: 'POST',
      headers: headers,
      credentials: 'same-origin',
      body: '{}'
    })
      .catch(function () {})
      .then(function () {
        finishLogout()
      })
  }

  function bind() {
    var btn = document.getElementById('navLogout')
    if (!btn || btn.getAttribute('data-bound') === '1') return
    btn.setAttribute('data-bound', '1')
    btn.addEventListener('click', doLogout)
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bind)
  } else {
    bind()
  }
})()
