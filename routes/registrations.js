const express = require('express')
const crypto = require('crypto')
const Event = require('../models/Event')
const Registration = require('../models/Registration')
const User = require('../models/User')
const { protect, authorize } = require('../middleware/auth')
const { notifyUser, notifyMany } = require('../utils/notify')

const router = express.Router()

async function countActive(eventId) {
  return Registration.countDocuments({
    eventId,
    status: { $in: ['pending', 'confirmed'] },
  })
}

function ensureCheckInCode(registration) {
  if (!registration.checkInCode) {
    registration.checkInCode = crypto.randomBytes(6).toString('hex').toUpperCase()
  }
  return registration
}

function normalizeNotes(value) {
  if (value == null) return ''
  return String(value).trim().slice(0, 500)
}

async function promoteFromWaitlist(eventId) {
  const event = await Event.findById(eventId)
  if (!event) return null
  const active = await countActive(eventId)
  if (active >= event.capacity) return null

  const candidate = await Registration.findOne({
    eventId,
    status: 'waitlisted',
  }).sort({ registeredAt: 1 })

  if (!candidate) return null

  candidate.status = 'confirmed'
  await candidate.save()
  await candidate.populate('userId', 'name email')
  return candidate
}

router.post('/check-in-by-code', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const code = String((req.body && req.body.code) || '')
      .trim()
      .toUpperCase()
    if (!code) {
      return res.status(400).json({ message: 'Check-in code is required' })
    }

    const registration = await Registration.findOne({ checkInCode: code })
      .populate('userId', 'name email avatar')
      .populate('eventId', 'title organizerId')

    if (!registration) {
      return res.status(404).json({ message: 'Invalid check-in code' })
    }

    const event = registration.eventId
    const isOwner = event && String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    if (registration.status === 'cancelled') {
      return res.status(400).json({ message: 'Registration is cancelled' })
    }

    if (registration.checkedIn) {
      return res.json({
        message: 'Already checked in',
        registration,
        alreadyCheckedIn: true,
      })
    }

    registration.checkedIn = true
    registration.checkedInAt = new Date()
    if (registration.status === 'waitlisted') {
      registration.status = 'confirmed'
    }
    await registration.save()

    res.json({
      message: 'Checked in successfully',
      registration,
      alreadyCheckedIn: false,
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Check-in failed' })
  }
})

router.post('/events/:eventId/manual', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    const email = String((req.body && req.body.email) || '').toLowerCase().trim()
    if (!email) {
      return res.status(400).json({ message: 'Participant email is required' })
    }

    const participant = await User.findOne({ email })
    if (!participant) {
      return res.status(404).json({ message: 'No user found with that email' })
    }
    if (participant.role === 'admin') {
      return res.status(400).json({ message: 'Cannot register admin accounts this way' })
    }
    if (String(participant._id) === String(event.organizerId)) {
      return res.status(400).json({ message: 'Organizer cannot be registered as a participant for their own event' })
    }

    const existing = await Registration.findOne({
      eventId: event._id,
      userId: participant._id,
    })
    if (existing && existing.status !== 'cancelled') {
      return res.status(409).json({ message: 'User is already registered for this event', registration: existing })
    }

    const active = await countActive(event._id)
    let status = req.body.status && ['pending', 'confirmed', 'waitlisted'].includes(req.body.status)
      ? req.body.status
      : active >= event.capacity
        ? 'waitlisted'
        : 'confirmed'

    const notes = normalizeNotes(req.body && req.body.notes)
    const price = Number(event.ticketPrice) || 0
    const paymentStatus =
      req.body && req.body.paymentStatus === 'paid'
        ? 'paid'
        : price > 0
          ? 'pending'
          : 'not_required'
    const amountDue = price > 0 ? price : 0

    let registration
    if (existing && existing.status === 'cancelled') {
      existing.status = status
      existing.registeredAt = new Date()
      existing.checkedIn = false
      existing.checkedInAt = null
      existing.notes = notes
      existing.paymentStatus = paymentStatus
      existing.amountDue = amountDue
      ensureCheckInCode(existing)
      await existing.save()
      registration = existing
    } else {
      registration = await Registration.create({
        eventId: event._id,
        userId: participant._id,
        status,
        notes,
        paymentStatus,
        amountDue,
      })
    }

    await registration.populate('userId', 'name email phone avatar role')
    res.status(201).json({
      message: 'Participant registered',
      registration,
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: 'User is already registered for this event' })
    }
    console.log(err)
    res.status(500).json({ message: 'Manual registration failed' })
  }
})

router.post('/events/:eventId', protect, async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    if (event.status !== 'published') {
      return res.status(400).json({ message: 'Event is not open for registration' })
    }
    if (String(event.organizerId) === String(req.user._id)) {
      return res.status(400).json({ message: 'Organizers cannot register for their own event' })
    }

    const deadline = event.registrationDeadline ? new Date(event.registrationDeadline) : null
    if (deadline && !Number.isNaN(deadline.getTime()) && Date.now() > deadline.getTime()) {
      return res.status(400).json({ message: 'Registration deadline has passed' })
    }

    if (req.user.role === 'admin') {
      return res.status(400).json({ message: 'Admin accounts cannot register as participants' })
    }

    const existing = await Registration.findOne({
      eventId: event._id,
      userId: req.user._id,
    })

    if (existing && existing.status !== 'cancelled') {
      return res.status(409).json({
        message: 'Already registered',
        registration: existing,
      })
    }

    const active = await countActive(event._id)
    const capacity = Number(event.capacity) || 0
    let status = 'confirmed'
    if (active >= capacity) {
      status = 'waitlisted'
    }

    const notes = normalizeNotes(req.body && req.body.notes)
    const price = Number(event.ticketPrice) || 0
    const paymentStatus = price > 0 ? 'pending' : 'not_required'
    const amountDue = price > 0 ? price : 0

    // Paid tickets still get a seat (confirmed/waitlisted); payment is tracked separately
    let registration
    if (existing && existing.status === 'cancelled') {
      existing.status = status
      existing.registeredAt = new Date()
      existing.checkedIn = false
      existing.checkedInAt = null
      existing.notes = notes
      existing.paymentStatus = paymentStatus
      existing.amountDue = amountDue
      ensureCheckInCode(existing)
      await existing.save()
      registration = existing
    } else {
      registration = new Registration({
        eventId: event._id,
        userId: req.user._id,
        status,
        notes,
        paymentStatus,
        amountDue,
      })
      ensureCheckInCode(registration)
      await registration.save()
    }

    await registration.populate('eventId', 'title date location status image ticketPrice currency')

    const eventTitle =
      registration.eventId && registration.eventId.title
        ? registration.eventId.title
        : event.title

    try {
      await notifyUser(req.user._id, {
        title:
          status === 'waitlisted'
            ? 'Waitlisted: ' + eventTitle
            : 'Registered: ' + eventTitle,
        body:
          status === 'waitlisted'
            ? 'You are on the waitlist. We will notify you if a seat opens.'
            : 'Your registration is ' + status + '.',
        link: '/registrations/' + registration._id + '/confirmation',
        type: status === 'waitlisted' ? 'waitlist' : 'registration',
        meta: { eventId: String(event._id), registrationId: String(registration._id) },
      })
      if (event.organizerId) {
        await notifyUser(event.organizerId, {
          title: 'New registration: ' + eventTitle,
          body: (req.user.name || 'A participant') + ' registered (' + status + ').',
          link: '/organizer/events/' + event._id + '/participants',
          type: 'registration',
        })
      }
    } catch (nerr) {
      console.log('notify on register', nerr && nerr.message)
    }

    res.status(201).json({
      message:
        status === 'waitlisted'
          ? 'Event is full. You are on the waitlist.'
          : price > 0
            ? 'Registered. Ticket payment is pending (pay at door or as instructed).'
            : 'Registration confirmed.',
      confirmation: {
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        eventTitle: eventTitle,
        registeredAt: registration.registeredAt,
        checkInCode: registration.checkInCode,
        registrationId: registration._id,
      },
      registration: {
        _id: registration._id,
        status: registration.status,
        paymentStatus: registration.paymentStatus,
        checkInCode: registration.checkInCode,
        notes: registration.notes,
        registeredAt: registration.registeredAt,
        eventId: registration.eventId,
      },
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: 'Already registered' })
    }
    console.log('Registration error:', err)
    const detail =
      err && err.message
        ? String(err.message).slice(0, 200)
        : 'Registration failed'
    res.status(500).json({ message: detail })
  }
})

router.post('/:id/cancel', protect, async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id)
    if (!registration) {
      return res.status(404).json({ message: 'Registration not found' })
    }
    if (String(registration.userId) !== String(req.user._id) && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your registration' })
    }
    if (registration.status === 'cancelled') {
      return res.json({ message: 'Already cancelled', registration })
    }

    const wasActive = ['pending', 'confirmed'].includes(registration.status)
    const eventId = registration.eventId

    registration.status = 'cancelled'
    registration.checkedIn = false
    registration.checkedInAt = null
    await registration.save()
    await registration.populate('eventId', 'title date location status')

    let promoted = null
    if (wasActive) {
      promoted = await promoteFromWaitlist(eventId)
    }

    res.json({
      message: 'Registration cancelled.',
      confirmation: {
        status: 'cancelled',
        eventTitle: registration.eventId ? registration.eventId.title : '',
      },
      registration,
      promoted: promoted
        ? {
            registrationId: promoted._id,
            userName: promoted.userId && promoted.userId.name,
            userEmail: promoted.userId && promoted.userId.email,
          }
        : null,
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Cancel failed' })
  }
})

router.get('/mine', protect, async (req, res) => {
  try {
    const registrations = await Registration.find({ userId: req.user._id })
      .populate('eventId', 'title date location status capacity registrationDeadline image')
      .sort({ registeredAt: -1 })
    res.json({ registrations })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to load registration history' })
  }
})

router.get('/events/:eventId', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    const registrations = await Registration.find({ eventId: event._id })
      .populate('userId', 'name email phone role avatar')
      .sort({ registeredAt: -1 })

    const [confirmed, pending, waitlisted, cancelled, checkedIn] = await Promise.all([
      Registration.countDocuments({ eventId: event._id, status: 'confirmed' }),
      Registration.countDocuments({ eventId: event._id, status: 'pending' }),
      Registration.countDocuments({ eventId: event._id, status: 'waitlisted' }),
      Registration.countDocuments({ eventId: event._id, status: 'cancelled' }),
      Registration.countDocuments({ eventId: event._id, checkedIn: true }),
    ])

    const seatsTaken = confirmed + pending
    const remainingSeats = Math.max(0, event.capacity - seatsTaken)

    res.json({
      event: {
        id: event._id,
        title: event.title,
        capacity: event.capacity,
        status: event.status,
      },
      stats: {
        registeredCount: seatsTaken,
        confirmed,
        pending,
        waitlisted,
        cancelled,
        remainingSeats,
        waitlistSize: waitlisted,
        checkedIn,
      },
      registrations,
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to load participants' })
  }
})

router.patch('/:id/status', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const { status } = req.body
    if (!['pending', 'confirmed', 'cancelled', 'waitlisted'].includes(status)) {
      return res.status(400).json({ message: 'invalid status' })
    }

    const registration = await Registration.findById(req.params.id)
    if (!registration) {
      return res.status(404).json({ message: 'Registration not found' })
    }

    const event = await Event.findById(registration.eventId)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    const wasActive = ['pending', 'confirmed'].includes(registration.status)
    registration.status = status
    if (status === 'cancelled') {
      registration.checkedIn = false
      registration.checkedInAt = null
    }
    if (req.body.notes !== undefined) {
      registration.notes = normalizeNotes(req.body.notes)
    }
    await registration.save()
    await registration.populate('userId', 'name email phone avatar')
    await registration.populate('eventId', 'title')

    let promoted = null
    if (status === 'cancelled' && wasActive) {
      promoted = await promoteFromWaitlist(event._id)
    }

    res.json({
      message: 'Registration status updated',
      registration,
      promoted: promoted
        ? {
            registrationId: promoted._id,
            userName: promoted.userId && promoted.userId.name,
            userEmail: promoted.userId && promoted.userId.email,
          }
        : null,
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update registration status' })
  }
})

router.post('/:id/check-in', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id)
    if (!registration) {
      return res.status(404).json({ message: 'Registration not found' })
    }

    const event = await Event.findById(registration.eventId)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }

    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }

    if (registration.status === 'cancelled') {
      return res.status(400).json({ message: 'Cannot check in a cancelled registration' })
    }

    const mark = req.body && req.body.checkedIn === false ? false : true
    registration.checkedIn = mark
    registration.checkedInAt = mark ? new Date() : null
    if (mark && registration.status === 'waitlisted') {
      registration.status = 'confirmed'
    }
    await registration.save()
    await registration.populate('userId', 'name email avatar')

    res.json({
      message: mark ? 'Checked in' : 'Check-in cleared',
      registration,
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Check-in failed' })
  }
})

router.patch('/:id/payment', protect, authorize('organizer', 'admin'), async (req, res) => {
  try {
    const registration = await Registration.findById(req.params.id)
    if (!registration) {
      return res.status(404).json({ message: 'Registration not found' })
    }
    const event = await Event.findById(registration.eventId)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    const isOwner = String(event.organizerId) === String(req.user._id)
    if (!isOwner && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Not your event' })
    }
    const next = req.body && req.body.paymentStatus
    if (!['not_required', 'pending', 'paid', 'refunded'].includes(next)) {
      return res.status(400).json({ message: 'Invalid payment status' })
    }
    registration.paymentStatus = next
    await registration.save()
    await registration.populate('userId', 'name email avatar')
    res.json({ message: 'Payment status updated', registration })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update payment' })
  }
})

module.exports = router
