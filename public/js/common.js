window.App = (function () {
  function getToken() {
    return localStorage.getItem('token')
  }

  function getUser() {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null')
    } catch (e) {
      return null
    }
  }

  function setSession(token, user) {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
  }

  function clearSession() {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
  }

  function api(url, options) {
    options = options || {}
    var headers = Object.assign({}, options.headers || {})
    var token = getToken()
    if (token) headers.Authorization = 'Bearer ' + token
    if (options.body && !headers['Content-Type'] && !(options.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json'
    }
    var opts = Object.assign({}, options, {
      headers: headers,
      credentials: 'same-origin',
    })
    return fetch(url, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = {}
        if (text) {
          try {
            data = JSON.parse(text)
          } catch (e) {
            data = { message: text.slice(0, 200) || 'Request failed' }
          }
        }
        return { ok: res.ok, status: res.status, data: data }
      })
    })
  }

  function show(el, text) {
    if (!el) return
    el.textContent = text || ''
    el.hidden = !text
  }

  function hide(el) {
    if (el) el.hidden = true
  }

  return {
    getToken: getToken,
    getUser: getUser,
    setSession: setSession,
    clearSession: clearSession,
    escapeHtml: escapeHtml,
    api: api,
    show: show,
    hide: hide
  }
})()
