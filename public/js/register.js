document.getElementById('registerForm').addEventListener('submit', function (e) {
  e.preventDefault()
  var msg = document.getElementById('msg')
  App.hide(msg)
  var body = {
    name: this.name.value,
    email: this.email.value,
    password: this.password.value,
    role: this.role.value,
    phone: this.phone.value
  }
  App.api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify(body)
  })
    .then(function (result) {
      if (!result.ok) {
        App.show(msg, result.data.message || 'Registration failed')
        return
      }
      App.setSession(result.data.token, result.data.user)
      window.location.href = '/dashboard'
    })
    .catch(function () {
      App.show(msg, 'Network error')
    })
})
