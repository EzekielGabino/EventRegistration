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
    var headers = options.headers || {}
    var token = getToken()
    if (token) headers.Authorization = 'Bearer ' + token
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json'
    }
    options.headers = headers
    options.credentials = 'same-origin'
    return fetch(url, options).then(function (res) {
      return res.json().then(function (data) {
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
