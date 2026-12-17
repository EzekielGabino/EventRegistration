;(function () {
  var list = document.getElementById('list')
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var statusFilter = document.getElementById('statusFilter')
  var modal = document.getElementById('qrModal')
  var modalCanvas = document.getElementById('qrModalCanvas')
  var modalTitle = document.getElementById('qrModalTitle')
  var modalCode = document.getElementById('qrModalCode')

  function renderQr(canvas, text, size) {
    if (!window.QRCode || !canvas) return
    QRCode.toCanvas(canvas, text, {
      width: size || 128,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' }
    }, function () {})
  }

  document.querySelectorAll('[data-qr-code]').forEach(function (el) {
    var code = el.getAttribute('data-qr-code')
    var canvas = el.querySelector('canvas')
    if (code && canvas) renderQr(canvas, code, 128)
  })

  function openModal(code, title) {
    if (!modal) return
    if (modalTitle) modalTitle.textContent = title || 'Check-in QR'
    if (modalCode) modalCode.textContent = code
    if (modalCanvas) renderQr(modalCanvas, code, 220)
    modal.hidden = false
  }

  function closeModal() {
    if (modal) modal.hidden = true
  }

  if (modal) {
    modal.addEventListener('click', function (e) {
      if (e.target.closest('[data-close-modal]')) closeModal()
    })
  }

  if (statusFilter && list) {
    statusFilter.addEventListener('change', function () {
      var val = statusFilter.value
      var cards = list.querySelectorAll('[data-status]')
      cards.forEach(function (card) {
        if (!val) {
          card.style.display = ''
          return
        }
        card.style.display = card.getAttribute('data-status') === val ? '' : 'none'
      })
    })
  }

  if (!list) return

  list.addEventListener('click', function (e) {
    var qrBtn = e.target.closest('[data-action="show-qr"]')
    if (qrBtn) {
      openModal(qrBtn.getAttribute('data-code'), qrBtn.getAttribute('data-title'))
      return
    }

    var btn = e.target.closest('[data-action="cancel"]')
    if (!btn) return
    var row = btn.closest('[data-id]')
    if (!row) return
    if (!window.confirm('Cancel this registration?')) return
    var id = row.getAttribute('data-id')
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
})()
