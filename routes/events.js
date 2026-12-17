const express = require('express')
const path = require('path')
const fs = require('fs')
const multer = require('multer')
const Event = require('../models/Event')
const { protect, authorize } = require('../middleware/auth')

const router = express.Router()

const uploadsDir = path.join(__dirname, '../public/uploads')
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true })
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir)
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
    const safeExt = ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext) ? ext : '.jpg'
    cb(null, 'event-' + Date.now() + '-' + Math.round(Math.random() * 1e6) + safeExt)
  },
})

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'))
    }
    cb(null, true)
  },
})

function parseSessions(raw) {
  if (raw == null) return undefined
  let list = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch (e) {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .map(function (s) {
      if (!s || !String(s.title || '').trim()) return null
      return {
        title: String(s.title).trim(),
        startTime: String(s.startTime || '').trim(),
        endTime: String(s.endTime || '').trim(),
        description: String(s.description || '').trim(),
        speaker: String(s.speaker || '').trim(),
      }
    })
    .filter(Boolean)
}

function parseSpeakers(raw) {
  if (raw == null) return undefined
  let list = raw
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw)
    } catch (e) {
      return []
    }
  }
  if (!Array.isArray(list)) return []
  return list
    .map(function (s) {
      if (!s || !String(s.name || '').trim()) return null
      return {
        name: String(s.name).trim(),
        role: String(s.role || '').trim(),
        bio: String(s.bio || '').trim(),
      }
    })
    .filter(Boolean)
}

function parseEventBody(body) {
  const title = body.title != null ? String(body.title).trim() : undefined
  const description = body.description != null ? String(body.description) : undefined
  const location = body.location != null ? String(body.location).trim() : undefined
  const capacity = body.capacity != null ? Number(body.capacity) : undefined
  const date = body.date != null ? new Date(body.date) : undefined
  const registrationDeadline =
    body.registrationDeadline != null ? new Date(body.registrationDeadline) : undefined
  const status = body.status
  const image =
    body.image != null ? String(body.image).trim() : undefined
  const sessions = body.sessions !== undefined ? parseSessions(body.sessions) : undefined
  const speakers = body.speakers !== undefined ? parseSpeakers(body.speakers) : undefined
  const ticketPrice =
    body.ticketPrice != null && body.ticketPrice !== ''
      ? Number(body.ticketPrice)
      : undefined
  const currency =
    body.currency != null ? String(body.currency).trim().toUpperCase() || 'USD' : undefined

  return {
    title,
    description,
    location,
    capacity,
    date,
    registrationDeadline,
    status,
    image,
    sessions,
    speakers,
    ticketPrice,
    currency,
  }
}

function validateCreate(fields) {
  if (!fields.title) return 'title is required'
  if (!fields.location) return 'location is required'
  if (!fields.date || Number.isNaN(fields.date.getTime())) return 'valid date is required'
  if (!fields.registrationDeadline || Number.isNaN(fields.registrationDeadline.getTime())) {
    return 'valid registrationDeadline is required'
  }
  if (!fields.capacity || fields.capacity < 1) return 'capacity must be at least 1'
  if (
    fields.status &&
    !['draft', 'published', 'cancelled', 'completed'].includes(fields.status)
  ) {
    return 'invalid status'
  }
  return null
}

router.get('/', async (req, res) => {
  try {
    const q = { status: 'published' }
    if (req.query.keyword) {
      const kw = String(req.query.keyword).trim()
      q.$or = [
        { title: { $regex: kw, $options: 'i' } },
        { description: { $regex: kw, $options: 'i' } },
        { location: { $regex: kw, $options: 'i' } },
      ]
    }
    if (req.query.location) {
      q.location = { $regex: String(req.query.location).trim(), $options: 'i' }
    }
    const events = await Event.find(q)
      .populate('organizerId', 'name email')
      .sort({ date: 1 })
    res.json({ events })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to list events' })
  }
})


router.post(
  '/upload-image',
  protect,
  authorize('organizer', 'admin'),
  function (req, res) {
    upload.single('image')(req, res, function (err) {
      if (err) {
        return res.status(400).json({ message: err.message || 'Upload failed' })
      }
      if (!req.file) {
        return res.status(400).json({ message: 'No image file provided' })
      }
      const url = '/uploads/' + req.file.filename
      res.status(201).json({ message: 'Image uploaded', url })
    })
  }
)

router.get('/mine', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const filter =
      req.user.role === 'admin' ? {} : { organizerId: req.user._id }
    const events = await Event.find(filter).sort({ date: -1 })
    res.json({ events })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to list your events' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate('organizerId', 'name email')
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }

    if (event.status === 'published') {
      return res.json({ event })
    }

    const auth = req.headers.authorization
    if (!auth || !auth.startsWith('Bearer ')) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const jwt = require('jsonwebtoken')
    const { JWT_SECRET } = require('../middleware/auth')
    let decoded
    try {
      decoded = jwt.verify(auth.slice(7), JWT_SECRET)
    } catch (e) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const isOwner = String(event.organizerId._id || event.organizerId) === String(decoded.id)
    const isAdmin = decoded.role === 'admin'
    if (!isOwner && !isAdmin) {
      return res.status(404).json({ message: 'Event not found' })
    }

    res.json({ event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to get event' })
  }
})

router.post('/', protect, authorize('organizer'), async (req, res) => {
  try {
    const fields = parseEventBody(req.body)
    const errMsg = validateCreate(fields)
    if (errMsg) {
      return res.status(400).json({ message: errMsg })
    }

    const status = fields.status || 'draft'
    const event = await Event.create({
      title: fields.title,
      description: fields.description || '',
      date: fields.date,
      location: fields.location,
      capacity: fields.capacity,
      registrationDeadline: fields.registrationDeadline,
      image: fields.image || '',
      organizerId: req.user._id,
      status,
      sessions: fields.sessions || [],
      speakers: fields.speakers || [],
      ticketPrice: fields.ticketPrice != null && !Number.isNaN(fields.ticketPrice) ? Math.max(0, fields.ticketPrice) : 0,
      currency: fields.currency || 'USD',
    })

    res.status(201).json({ message: 'Event created', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to create event' })
  }
})

router.put('/:id', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    const fields = parseEventBody(req.body)

    if (fields.title !== undefined) {
      if (!fields.title) return res.status(400).json({ message: 'title is required' })
      event.title = fields.title
    }
    if (fields.description !== undefined) event.description = fields.description
    if (fields.location !== undefined) {
      if (!fields.location) return res.status(400).json({ message: 'location is required' })
      event.location = fields.location
    }
    if (fields.capacity !== undefined) {
      if (!fields.capacity || fields.capacity < 1) {
        return res.status(400).json({ message: 'capacity must be at least 1' })
      }
      event.capacity = fields.capacity
    }
    if (fields.date !== undefined) {
      if (Number.isNaN(fields.date.getTime())) {
        return res.status(400).json({ message: 'valid date is required' })
      }
      event.date = fields.date
    }
    if (fields.registrationDeadline !== undefined) {
      if (Number.isNaN(fields.registrationDeadline.getTime())) {
        return res.status(400).json({ message: 'valid registrationDeadline is required' })
      }
      event.registrationDeadline = fields.registrationDeadline
    }
    if (fields.status !== undefined) {
      if (!['draft', 'published', 'cancelled', 'completed'].includes(fields.status)) {
        return res.status(400).json({ message: 'invalid status' })
      }
      event.status = fields.status
    }
    if (fields.image !== undefined) {
      event.image = fields.image || ''
    }
    if (fields.sessions !== undefined) {
      event.sessions = fields.sessions
    }
    if (fields.speakers !== undefined) {
      event.speakers = fields.speakers
    }

    await event.save()
    res.json({ message: 'Event updated', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update event' })
  }
})

router.patch('/:id/status', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    const { status } = req.body
    if (!['draft', 'published', 'cancelled', 'completed'].includes(status)) {
      return res.status(400).json({ message: 'invalid status' })
    }

    event.status = status
    await event.save()
    res.json({ message: 'Status updated', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update status' })
  }
})


router.post('/:id/duplicate', protect, authorize('organizer'), async (req, res) => {
  try {
    const source = await Event.findById(req.params.id)
    if (!source) {
      return res.status(404).json({ message: 'Event not found' })
    }
    const isOwner = String(source.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    const copy = await Event.create({
      title: source.title + ' (Copy)',
      description: source.description || '',
      date: source.date,
      location: source.location,
      capacity: source.capacity,
      registrationDeadline: source.registrationDeadline,
      image: source.image || '',
      organizerId: req.user.role === 'admin' ? source.organizerId : req.user._id,
      status: 'draft',
      sessions: (source.sessions || []).map(function (s) {
        return {
          title: s.title,
          startTime: s.startTime || '',
          endTime: s.endTime || '',
          description: s.description || '',
          speaker: s.speaker || '',
        }
      }),
      speakers: (source.speakers || []).map(function (s) {
        return {
          name: s.name,
          role: s.role || '',
          bio: s.bio || '',
        }
      }),
    })

    res.status(201).json({ message: 'Event duplicated as draft', event: copy })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to duplicate event' })
  }
})

router.post('/:id/cancel', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    event.status = 'cancelled'
    await event.save()
    res.json({ message: 'Event cancelled', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to cancel event' })
  }
})

module.exports = router
