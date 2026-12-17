;(function () {
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var profileForm = document.getElementById('profileForm')
  var passwordForm = document.getElementById('passwordForm')
  var avatarFile = document.getElementById('avatarFile')
  var avatarUploadBtn = document.getElementById('avatarUploadBtn')
  var avatarPreview = document.getElementById('avatarPreview')

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || '').trim())
  }

  if (profileForm) {
    profileForm.addEventListener('submit', function (e) {
      e.preventDefault()
      App.hide(msg)
      App.hide(ok)
      var name = profileForm.name.value.trim()
      var email = profileForm.email.value.trim()
      if (name.length < 2) return App.show(msg, 'Name must be at least 2 characters')
      if (!validEmail(email)) return App.show(msg, 'Enter a valid email address')
      App.api('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({
          name: name,
          email: email,
          phone: profileForm.phone.value.trim()
        })
      })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Update failed')
            return
          }
          if (result.data.user) {
            var sessionUser = App.getUser() || {}
            sessionUser.name = result.data.user.name
            sessionUser.email = result.data.user.email
            sessionUser.phone = result.data.user.phone
            if (result.data.user.avatar) sessionUser.avatar = result.data.user.avatar
            App.setSession(App.getToken(), sessionUser)
          }
          App.show(ok, 'Profile saved')
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
    })
  }

  if (passwordForm) {
    passwordForm.addEventListener('submit', function (e) {
      e.preventDefault()
      App.hide(msg)
      App.hide(ok)
      var currentPassword = passwordForm.currentPassword.value
      var newPassword = passwordForm.newPassword.value
      var confirmPassword = passwordForm.confirmPassword.value
      if (!currentPassword) return App.show(msg, 'Current password is required')
      if (!newPassword || newPassword.length < 6) return App.show(msg, 'New password must be at least 6 characters')
      if (newPassword !== confirmPassword) return App.show(msg, 'New passwords do not match')
      if (!window.confirm('Change your password now?')) return
      App.api('/api/auth/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: currentPassword,
          newPassword: newPassword
        })
      })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Password update failed')
            return
          }
          passwordForm.reset()
          App.show(ok, 'Password updated')
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
    })
  }

  if (avatarFile && avatarPreview) {
    avatarFile.addEventListener('change', function () {
      if (!avatarFile.files || !avatarFile.files[0]) return
      var file = avatarFile.files[0]
      var label = document.getElementById('avatarFileLabel')
      if (label) label.textContent = file.name.length > 22 ? file.name.slice(0, 20) + '…' : file.name
      if (!file.type || file.type.indexOf('image/') !== 0) {
        App.show(msg, 'Please choose an image file')
        return
      }
      if (file.size > 2 * 1024 * 1024) {
        App.show(msg, 'Image must be under 2MB')
        return
      }
      avatarPreview.src = URL.createObjectURL(file)
    })
  }

  if (avatarUploadBtn) {
    avatarUploadBtn.addEventListener('click', function () {
      App.hide(msg)
      App.hide(ok)
      if (!avatarFile || !avatarFile.files || !avatarFile.files[0]) {
        App.show(msg, 'Choose an image first')
        return
      }
      var file = avatarFile.files[0]
      if (file.size > 2 * 1024 * 1024) {
        App.show(msg, 'Image must be under 2MB')
        return
      }
      var fd = new FormData()
      fd.append('avatar', file)
      var headers = {}
      var token = App.getToken()
      if (token) headers.Authorization = 'Bearer ' + token
      fetch('/api/auth/upload-avatar', {
        method: 'POST',
        headers: headers,
        credentials: 'same-origin',
        body: fd
      })
        .then(function (res) {
          return res.json().then(function (data) {
            return { ok: res.ok, data: data }
          })
        })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Upload failed')
            return
          }
          if (result.data.url) {
            avatarPreview.src = result.data.url
            var sessionUser = App.getUser() || {}
            sessionUser.avatar = result.data.url
            App.setSession(App.getToken(), sessionUser)
          }
          App.show(ok, 'Photo updated')
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
    })
  }
})()
