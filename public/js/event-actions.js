;(function () {
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var regBtn = document.getElementById('regBtn')
  var cancelBtn = document.getElementById('cancelBtn')
  var notesEl = document.getElementById('regNotes')

  if (regBtn) {
    regBtn.addEventListener('click', function () {
      var id = regBtn.getAttribute('data-event-id')
      var notes = notesEl ? notesEl.value : ''
      regBtn.disabled = true
      App.api('/api/registrations/events/' + id, {
        method: 'POST',
        body: JSON.stringify({ notes: notes })
      })
        .then(function (result) {
          regBtn.disabled = false
          if (!result.ok) {
            App.show(msg, result.data.message || 'Registration failed')
            return
          }
          var reg = result.data.registration || {}
          var conf = result.data.confirmation || {}
          var rid = reg._id || conf.registrationId
          if (rid) {
            window.location.href = '/registrations/' + rid + '/confirmation'
            return
          }
          window.location.reload()
        })
        .catch(function () {
          regBtn.disabled = false
          App.show(msg, 'Network error')
        })
    })
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', function () {
      var id = cancelBtn.getAttribute('data-reg-id')
      if (!window.confirm('Cancel this registration?')) return
      App.api('/api/registrations/' + id + '/cancel', { method: 'POST' })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Cancel failed')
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
