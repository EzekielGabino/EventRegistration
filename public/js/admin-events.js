;(function () {
  var msg = document.getElementById('msg')
  var list = document.getElementById('list')
  if (!list) return

  list.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-action]')
    if (!btn) return
    var row = btn.closest('[data-id]')
    if (!row) return
    var id = row.getAttribute('data-id')
    var action = btn.getAttribute('data-action')

    function done(result) {
      if (!result.ok) {
        App.show(msg, result.data.message || 'Action failed')
        return
      }
      window.location.reload()
    }

    if (action === 'approve') {
      if (!window.confirm('Publish this event?')) return
      App.api('/api/admin/events/' + id + '/approve', { method: 'POST' }).then(done)
      return
    }
    if (action === 'reject') {
      if (!window.confirm('Reject this draft event (mark cancelled)?')) return
      App.api('/api/admin/events/' + id + '/reject', { method: 'POST' }).then(done)
      return
    }
    if (action === 'cancel') {
      if (!window.confirm('Cancel this event for all participants?')) return
      App.api('/api/admin/events/' + id + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'cancelled' })
      }).then(done)
      return
    }
    if (action === 'complete') {
      if (!window.confirm('Mark this event as completed?')) return
      App.api('/api/admin/events/' + id + '/status', {
        method: 'PATCH',
        body: JSON.stringify({ status: 'completed' })
      }).then(done)
      return
    }
    if (action === 'delete') {
      if (!window.confirm('Delete this event and all of its registrations? This cannot be undone.')) return
      App.api('/api/admin/events/' + id, { method: 'DELETE' }).then(done)
    }
  })
})()
