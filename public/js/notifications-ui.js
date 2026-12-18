;(function () {
  function refreshBadge() {
    if (!window.App || !App.api) return
    App.api('/api/notifications/unread-count')
      .then(function (result) {
        var badge = document.getElementById('notifBadge')
        if (!badge) return
        var n = (result.data && result.data.unread) || 0
        if (n > 0) {
          badge.hidden = false
          badge.textContent = n > 99 ? '99+' : String(n)
        } else {
          badge.hidden = true
        }
      })
      .catch(function () {})
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refreshBadge)
  } else {
    refreshBadge()
  }
  // light poll
  setInterval(refreshBadge, 60000)
})()
