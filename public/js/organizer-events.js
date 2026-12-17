;(function () {
  var list = document.getElementById('list')
  var msg = document.getElementById('msg')
  if (!list) return

  list.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]')
    if (!btn) return
    var row = btn.closest('[data-id]')
    if (!row) return
    var id = row.getAttribute('data-id')
    var action = btn.getAttribute('data-action')

    if (action === 'duplicate') {
      if (!window.confirm('Duplicate this event as a new draft?')) return
      App.api('/api/events/' + id + '/duplicate', { method: 'POST', body: '{}' })
        .then(function (result) {
          if (!result.ok) {
            App.show(msg, result.data.message || 'Duplicate failed')
            return
          }
          window.location.reload()
        })
        .catch(function () {
          App.show(msg, 'Network error')
        })
      return
    }

    var statusMap = {
      publish: 'published',
      draft: 'draft',
      complete: 'completed',
      cancel: 'cancelled'
    }
    var status = statusMap[action]
    if (!status) return

    var labels = {
      publish: 'Publish this event?',
      draft: 'Move this event back to draft (unpublish)?',
      complete: 'Mark this event as completed?',
      cancel: 'Cancel this event? Participants will no longer be able to register.'
    }
    if (!window.confirm(labels[action] || 'Continue?')) return

    var url =
      action === 'cancel'
        ? '/api/events/' + id + '/cancel'
        : '/api/events/' + id + '/status'
    var options = {
      method: action === 'cancel' ? 'POST' : 'PATCH'
    }
    if (action !== 'cancel') {
      options.body = JSON.stringify({ status: status })
    }

    App.api(url, options)
      .then(function (result) {
        if (!result.ok) {
          App.show(msg, result.data.message || 'Action failed')
          return
        }
        window.location.reload()
      })
      .catch(function () {
        App.show(msg, 'Network error')
      })
  })
})()
