document.getElementById('loginForm').addEventListener('submit', function (e) {
  e.preventDefault()
  var msg = document.getElementById('msg')
  App.hide(msg)
  var body = {
    email: this.email.value,
    password: this.password.value
  }
  App.api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(body)
  })
    .then(function (result) {
      if (!result.ok) {
        App.show(msg, result.data.message || 'Login failed')
        return
      }
      App.setSession(result.data.token, result.data.user)
      window.location.href = '/dashboard'
    })
    .catch(function () {
      App.show(msg, 'Network error')
    })
})
