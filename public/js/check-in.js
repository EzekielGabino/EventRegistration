;(function () {
  var form = document.getElementById('checkInForm')
  var codeInput = document.getElementById('checkInCode')
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var result = document.getElementById('checkInResult')
  var list = document.getElementById('checkInList')

  function showResult(html, isError) {
    if (!result) return
    result.hidden = false
    result.className = 'checkin-result ' + (isError ? 'is-error' : 'is-ok')
    result.innerHTML = html
  }

  if (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault()
      App.hide(msg)
      App.hide(ok)
      var code = (codeInput.value || '').trim()
      if (!code) return
      App.api('/api/registrations/check-in-by-code', {
        method: 'POST',
        body: JSON.stringify({ code: code })
      })
        .then(function (res) {
          if (!res.ok) {
            showResult('<strong>Failed:</strong> ' + (res.data.message || 'Invalid code'), true)
            return
          }
          var r = res.data.registration || {}
          var u = r.userId || {}
          var already = res.data.alreadyCheckedIn
          showResult(
            '<strong>' +
              (already ? 'Already checked in' : 'Checked in') +
              ':</strong> ' +
              App.escapeHtml(u.name || 'Guest') +
              ' (' +
              App.escapeHtml(u.email || '') +
              ')',
            false
          )
          codeInput.value = ''
          codeInput.focus()
          setTimeout(function () {
            window.location.reload()
          }, 900)
        })
        .catch(function () {
          showResult('<strong>Network error</strong>', true)
        })
    })
  }

  if (list) {
    list.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]')
      if (!btn) return
      var row = btn.closest('[data-id]')
      if (!row) return
      var id = row.getAttribute('data-id')
      var action = btn.getAttribute('data-action')
      var checkedIn = action === 'check'
      App.api('/api/registrations/' + id + '/check-in', {
        method: 'POST',
        body: JSON.stringify({ checkedIn: checkedIn })
      })
        .then(function (res) {
          if (!res.ok) {
            App.show(msg, res.data.message || 'Update failed')
            return
          }
          window.location.reload()
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
    })
  }
})()
