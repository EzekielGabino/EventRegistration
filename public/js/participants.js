;(function () {
  var list = document.getElementById('list')
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var search = document.getElementById('participantSearch')
  var copyBtn = document.getElementById('copyEventLink')
  var manualForm = document.getElementById('manualRegForm')

  if (copyBtn) {
    copyBtn.addEventListener('click', function () {
      var path = copyBtn.getAttribute('data-url') || ''
      var url = window.location.origin + path
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () {
          App.show(ok, 'Event link copied')
        }).catch(function () {
          App.show(msg, 'Could not copy link')
        })
      } else {
        window.prompt('Copy this link', url)
      }
    })
  }

  if (manualForm) {
    manualForm.addEventListener('submit', function (e) {
      e.preventDefault()
      App.hide(msg)
      App.hide(ok)
      var eventId = manualForm.getAttribute('data-event-id')
      var email = (manualForm.email.value || '').trim()
      var status = manualForm.status.value
      var notes = manualForm.notes ? manualForm.notes.value : ''
      if (!email || email.indexOf('@') === -1) {
        App.show(msg, 'Enter a valid participant email')
        return
      }
      if (!window.confirm('Register ' + email + ' as ' + status + '?')) return
      App.api('/api/registrations/events/' + eventId + '/manual', {
        method: 'POST',
        body: JSON.stringify({ email: email, status: status, notes: notes })
      })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Could not register attendee')
            return
          }
          window.location.reload()
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
    })
  }

  if (search && list) {
    search.addEventListener('input', function () {
      var q = (search.value || '').toLowerCase().trim()
      var rows = list.querySelectorAll('tbody tr[data-id], tr[data-id]')
      rows.forEach(function (row) {
        var text = (row.textContent || '').toLowerCase()
        row.style.display = !q || text.indexOf(q) !== -1 ? '' : 'none'
      })
    })
  }

  if (!list) return

  list.addEventListener('click', function (e) {
    var payBtn = e.target.closest('[data-payment]')
    if (payBtn) {
      var rowP = payBtn.closest('[data-id]')
      if (!rowP) return
      var idP = rowP.getAttribute('data-id')
      var payStatus = payBtn.getAttribute('data-payment')
      if (!window.confirm('Set payment status to "' + payStatus + '"?')) return
      App.api('/api/registrations/' + idP + '/payment', {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus: payStatus })
      })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Payment update failed')
            return
          }
          window.location.reload()
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
      return
    }

    var checkBtn = e.target.closest('[data-checkin]')
    if (checkBtn) {
      var row = checkBtn.closest('[data-id]')
      if (!row) return
      var id = row.getAttribute('data-id')
      var mark = checkBtn.getAttribute('data-checkin') === '1'
      App.api('/api/registrations/' + id + '/check-in', {
        method: 'POST',
        body: JSON.stringify({ checkedIn: mark })
      })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Check-in failed')
            return
          }
          window.location.reload()
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
      return
    }

    var btn = e.target.closest('[data-status]')
    if (!btn) return
    var row2 = btn.closest('[data-id]')
    if (!row2) return
    var id2 = row2.getAttribute('data-id')
    var status = btn.getAttribute('data-status')
    if (!window.confirm('Change registration status to "' + status + '"?')) return
    App.api('/api/registrations/' + id2 + '/status', {
      method: 'PATCH',
      body: JSON.stringify({ status: status })
    })
      .then(function (result) {
        if (!result.ok) {
          App.show(msg, result.data.message || 'Update failed')
          return
        }
        window.location.reload()
      })
      .catch(function () {
        App.show(msg, 'Network error')
      })
  })
})()


;(function () {
  var search = document.getElementById('participantSearch')
  var chips = document.getElementById('statusChips')
  var list = document.getElementById('list')
  if (!list) return
  var activeStatus = ''

  function applyFilters() {
    var q = search ? search.value.trim().toLowerCase() : ''
    list.querySelectorAll('tbody tr').forEach(function (row) {
      var status = row.getAttribute('data-status') || ''
      var name = (row.querySelector('strong') && row.querySelector('strong').textContent || '').toLowerCase()
      var email = (row.cells[1] && row.cells[1].textContent || '').toLowerCase()
      var statusOk = !activeStatus || status === activeStatus
      var textOk = !q || name.indexOf(q) !== -1 || email.indexOf(q) !== -1
      row.style.display = statusOk && textOk ? '' : 'none'
    })
  }

  if (search) search.addEventListener('input', applyFilters)
  if (chips) {
    chips.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-status]')
      if (!btn) return
      activeStatus = btn.getAttribute('data-status') || ''
      chips.querySelectorAll('.chip').forEach(function (c) { c.classList.remove('is-active') })
      btn.classList.add('is-active')
      applyFilters()
    })
  }
})()
