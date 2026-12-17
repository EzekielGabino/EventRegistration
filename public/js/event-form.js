;(function () {
  var form = document.getElementById('eventForm')
  var msg = document.getElementById('msg')
  var ok = document.getElementById('ok')
  var imageFile = document.getElementById('imageFile')
  var imageFileLabel = document.getElementById('imageFileLabel')
  var imageUrl = document.getElementById('imageUrl')
  var imagePreview = document.getElementById('imagePreview')
  var sessionsList = document.getElementById('sessionsList')
  var speakersList = document.getElementById('speakersList')
  var addSessionBtn = document.getElementById('addSessionBtn')
  var addSpeakerBtn = document.getElementById('addSpeakerBtn')

  function sessionRow(data) {
    data = data || {}
    var wrap = document.createElement('div')
    wrap.className = 'dynamic-row'
    wrap.innerHTML =
      '<input type="text" data-field="title" placeholder="Session title" value="' +
      App.escapeHtml(data.title || '') +
      '" />' +
      '<div class="dynamic-row-inline">' +
      '<input type="text" data-field="startTime" placeholder="Start (e.g. 10:00)" value="' +
      App.escapeHtml(data.startTime || '') +
      '" />' +
      '<input type="text" data-field="endTime" placeholder="End (e.g. 11:00)" value="' +
      App.escapeHtml(data.endTime || '') +
      '" />' +
      '</div>' +
      '<input type="text" data-field="speaker" placeholder="Speaker (optional)" value="' +
      App.escapeHtml(data.speaker || '') +
      '" />' +
      '<textarea data-field="description" rows="2" placeholder="Description (optional)">' +
      App.escapeHtml(data.description || '') +
      '</textarea>' +
      '<button type="button" class="linkish" data-remove>Remove</button>'
    wrap.querySelector('[data-remove]').addEventListener('click', function () {
      wrap.remove()
    })
    return wrap
  }

  function speakerRow(data) {
    data = data || {}
    var wrap = document.createElement('div')
    wrap.className = 'dynamic-row'
    wrap.innerHTML =
      '<input type="text" data-field="name" placeholder="Name" value="' +
      App.escapeHtml(data.name || '') +
      '" />' +
      '<input type="text" data-field="role" placeholder="Role / title" value="' +
      App.escapeHtml(data.role || '') +
      '" />' +
      '<textarea data-field="bio" rows="2" placeholder="Short bio">' +
      App.escapeHtml(data.bio || '') +
      '</textarea>' +
      '<button type="button" class="linkish" data-remove>Remove</button>'
    wrap.querySelector('[data-remove]').addEventListener('click', function () {
      wrap.remove()
    })
    return wrap
  }

  function collectRows(container, fields) {
    var rows = []
    if (!container) return rows
    container.querySelectorAll('.dynamic-row').forEach(function (row) {
      var obj = {}
      fields.forEach(function (f) {
        var el = row.querySelector('[data-field="' + f + '"]')
        obj[f] = el ? el.value : ''
      })
      rows.push(obj)
    })
    return rows
  }

  if (sessionsList) {
    var initialSessions = window.__EVENT_SESSIONS__ || []
    if (!initialSessions.length) {
      // start empty
    } else {
      initialSessions.forEach(function (s) {
        sessionsList.appendChild(sessionRow(s))
      })
    }
  }
  if (speakersList) {
    ;(window.__EVENT_SPEAKERS__ || []).forEach(function (s) {
      speakersList.appendChild(speakerRow(s))
    })
  }
  if (addSessionBtn && sessionsList) {
    addSessionBtn.addEventListener('click', function () {
      sessionsList.appendChild(sessionRow())
    })
  }
  if (addSpeakerBtn && speakersList) {
    addSpeakerBtn.addEventListener('click', function () {
      speakersList.appendChild(speakerRow())
    })
  }

  if (imageFile && imagePreview) {
    imageFile.addEventListener('change', function () {
      if (!imageFile.files || !imageFile.files[0]) return
      imagePreview.src = URL.createObjectURL(imageFile.files[0])
    })
  }

  function uploadImageIfNeeded() {
    if (!imageFile || !imageFile.files || !imageFile.files[0]) {
      return Promise.resolve(imageUrl ? imageUrl.value : '')
    }
    var fd = new FormData()
    fd.append('image', imageFile.files[0])
    var headers = {}
    var token = App.getToken()
    if (token) headers.Authorization = 'Bearer ' + token
    return fetch('/api/events/upload-image', {
      method: 'POST',
      headers: headers,
      credentials: 'same-origin',
      body: fd
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data }
        })
      })
      .then(function (result) {
        if (!result.ok) throw new Error(result.data.message || 'Image upload failed')
        return result.data.url
      })
  }

  if (!form) return

  form.addEventListener('submit', function (e) {
    e.preventDefault()
    App.hide(msg)
    App.hide(ok)

    var title = form.title.value.trim()
    var location = form.location.value.trim()
    var capacity = Number(form.capacity.value)
    var dateVal = form.date.value
    var deadlineVal = form.registrationDeadline.value
    if (!title) return App.show(msg, 'Title is required')
    if (!dateVal) return App.show(msg, 'Date and time are required')
    if (!location) return App.show(msg, 'Location is required')
    if (!capacity || capacity < 1) return App.show(msg, 'Capacity must be at least 1')
    if (!deadlineVal) return App.show(msg, 'Registration deadline is required')
    var eventDate = new Date(dateVal)
    var deadline = new Date(deadlineVal)
    if (Number.isNaN(eventDate.getTime()) || Number.isNaN(deadline.getTime())) {
      return App.show(msg, 'Enter valid dates')
    }
    if (deadline.getTime() > eventDate.getTime()) {
      return App.show(msg, 'Registration deadline must be on or before the event date')
    }

    uploadImageIfNeeded()
      .then(function (img) {
        var body = {
          title: title,
          description: form.description.value,
          date: dateVal,
          location: location,
          capacity: capacity,
          registrationDeadline: deadlineVal,
          status: form.status.value,
          image: img || '',
          ticketPrice: form.ticketPrice ? Number(form.ticketPrice.value) : 0,
          currency: form.currency ? form.currency.value : 'USD',
          sessions: collectRows(sessionsList, ['title', 'startTime', 'endTime', 'speaker', 'description']),
          speakers: collectRows(speakersList, ['name', 'role', 'bio'])
        }
        var mode = form.getAttribute('data-mode')
        var id = form.getAttribute('data-event-id')
        var url = mode === 'edit' ? '/api/events/' + id : '/api/events'
        var method = mode === 'edit' ? 'PUT' : 'POST'
        return App.api(url, { method: method, body: JSON.stringify(body) })
      })
      .then(function (result) {
        if (!result.ok) {
          App.show(msg, result.data.message || 'Save failed')
          return
        }
        App.show(ok, 'Saved')
        window.location.href = '/organizer/events'
      })
      .catch(function (err) {
        App.show(msg, err.message || 'Network error')
      })
  })
})()
