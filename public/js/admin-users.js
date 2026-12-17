;(function () {
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var list = document.getElementById('list')
  var createForm = document.getElementById('createForm')

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim())
  }

  if (createForm) {
    createForm.addEventListener('submit', function (e) {
      e.preventDefault()
      App.hide(ok)
      App.hide(msg)
      var name = createForm.name.value.trim()
      var email = createForm.email.value.trim()
      var password = createForm.password.value
      if (!name) return App.show(msg, 'Name is required')
      if (!validEmail(email)) return App.show(msg, 'Enter a valid email')
      if (!password || password.length < 6) return App.show(msg, 'Password must be at least 6 characters')
      if (!window.confirm('Create user ' + email + ' as ' + createForm.role.value + '?')) return
      App.api('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          name: name,
          email: email,
          password: password,
          role: createForm.role.value,
          phone: createForm.phone.value
        })
      })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Create failed')
            return
          }
          window.location.reload()
        })
        .catch(function () {
          App.show(msg, 'Network error')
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

      if (action === 'save-role') {
        var role = row.querySelector('[data-field="role"]').value
        if (!window.confirm('Change this user role to "' + role + '"?')) return
        App.api('/api/admin/users/' + id, {
          method: 'PUT',
          body: JSON.stringify({ role: role })
        }).then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Update failed')
            return
          }
          window.location.reload()
        })
        return
      }

      if (action === 'suspend') {
        if (!window.confirm('Suspend this account? They will not be able to sign in.')) return
        App.api('/api/admin/users/' + id + '/suspend', { method: 'POST' }).then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Action failed')
            return
          }
          window.location.reload()
        })
        return
      }

      if (action === 'reactivate') {
        if (!window.confirm('Reactivate this account?')) return
        App.api('/api/admin/users/' + id + '/reactivate', { method: 'POST' }).then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Action failed')
            return
          }
          window.location.reload()
        })
        return
      }

      if (action === 'delete') {
        if (!window.confirm('Permanently delete this user? This cannot be undone.')) return
        App.api('/api/admin/users/' + id, { method: 'DELETE' }).then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Delete failed')
            return
          }
          window.location.reload()
        })
      }
    })
  }
})()
