;(function () {
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var list = document.getElementById('list')
  var modal = document.getElementById('qrModal')
  var modalImg = document.getElementById('qrModalImg')
  var modalTitle = document.getElementById('qrModalTitle')
  var modalCode = document.getElementById('qrModalCode')
  var statusFilter = document.getElementById('statusFilter')

  function openModal(code, title) {
    if (!modal || !code) return
    if (modalTitle) modalTitle.textContent = title || 'Check-in QR'
    if (modalCode) modalCode.textContent = code
    if (modalImg) {
      modalImg.src =
        'https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=' +
        encodeURIComponent(code)
      modalImg.alt = 'QR for ' + code
    }
    modal.hidden = false
  }

  function closeModal() {
    if (modal) modal.hidden = true
  }

  if (list) {
    list.addEventListener('click', function (e) {
      var qrBtn = e.target.closest('[data-action="show-qr"]')
      if (qrBtn) {
        openModal(qrBtn.getAttribute('data-code'), qrBtn.getAttribute('data-title'))
        return
      }
      var cancelBtn = e.target.closest('[data-action="cancel"]')
      if (cancelBtn) {
        var card = cancelBtn.closest('[data-id]')
        if (!card) return
        var id = card.getAttribute('data-id')
        if (!window.confirm('Cancel this registration?')) return
        App.api('/api/registrations/' + id + '/cancel', { method: 'POST' })
          .then(function (result) {
            if (!result.ok) {
              App.show(msg, (result.data && result.data.message) || 'Cancel failed')
              return
            }
            window.location.reload()
          })
          .catch(function () {
            App.show(msg, 'Network error')
          })
      }
    })
  }

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close-modal]')) closeModal()
    })
  }

  if (statusFilter && list) {
    statusFilter.addEventListener('change', function () {
      var val = statusFilter.value
      list.querySelectorAll('.reg-card').forEach(function (card) {
        var st = card.getAttribute('data-status')
        card.hidden = !!(val && st !== val)
      })
    })
  }
})()
