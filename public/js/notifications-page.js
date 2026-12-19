;(function () {
  var list = document.getElementById('notifList')
  var msg = document.getElementById('msg')
  var markAll = document.getElementById('markAllRead')

  function render(items) {
    if (!list) return
    if (!items || !items.length) {
      list.innerHTML = '<div class="empty-state"><p>No notifications yet.</p></div>'
      return
    }
    list.innerHTML = items
      .map(function (n) {
        var cls = n.read ? 'notif-item is-read' : 'notif-item'
        var href = n.link || '#'
        return (
          '<a class="' +
          cls +
          '" href="' +
          App.escapeHtml(href) +
          '" data-id="' +
          n._id +
          '">' +
          '<strong>' +
          App.escapeHtml(n.title) +
          '</strong>' +
          '<span class="meta">' +
          App.escapeHtml(n.body || '') +
          '</span>' +
          '<span class="meta notif-time">' +
          App.escapeHtml(n.createdAt ? new Date(n.createdAt).toLocaleString() : '') +
          '</span>' +
          '</a>'
        )
      })
      .join('')
  }

  function load() {
    App.api('/api/notifications')
      .then(function (result) {
        if (!result.ok) {
          App.show(msg, (result.data && result.data.message) || 'Failed to load')
          return
        }
        App.hide(msg)
        render((result.data && result.data.notifications) || [])
      })
      .catch(function () {
        App.show(msg, 'Network error')
      })
  }

  if (list) {
    list.addEventListener('click', function (e) {
      var a = e.target.closest('.notif-item')
      if (!a) return
      var id = a.getAttribute('data-id')
      if (id) {
        App.api('/api/notifications/' + id + '/read', { method: 'POST' }).catch(function () {})
      }
    })
  }

  if (markAll) {
    markAll.addEventListener('click', function () {
      App.api('/api/notifications/read-all', { method: 'POST' }).then(function () {
        load()
      })
    })
  }

  load()
})()
