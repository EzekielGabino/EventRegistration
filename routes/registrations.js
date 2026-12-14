const express = require('express')
const Event = require('../models/Event')
const Registration = require('../models/Registration')
const { protect, authorize } = require('../middleware/auth')

const router = express.Router()

async function countActive(eventId) {
  return Registration.countDocuments({
    eventId,
    status: { $in: ['pending', 'confirmed'] },
  })
}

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
    if (new Date() > new Date(event.registrationDeadline)) {
      return res.status(400).json({ message: 'Registration deadline has passed' })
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
    let status = 'confirmed'
    if (active >= event.capacity) {
      status = 'waitlisted'
    }

    let registration
    if (existing && existing.status === 'cancelled') {
      existing.status = status
      existing.registeredAt = new Date()
      await existing.save()
      registration = existing
    } else {
      registration = await Registration.create({
        eventId: event._id,
        userId: req.user._id,
        status,
      })
    }

    await registration.populate('eventId', 'title date location status')

    res.status(201).json({
      message:
        status === 'waitlisted'
          ? 'Event is full. You are on the waitlist.'
          : 'Registration confirmed.',
      confirmation: {
        status: registration.status,
        eventTitle: registration.eventId.title,
        registeredAt: registration.registeredAt,
      },
      registration,
    })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.status(409).json({ message: 'Already registered' })
    }
    console.log(err)
    res.status(500).json({ message: 'Registration failed' })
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

    registration.status = 'cancelled'
    await registration.save()
    await registration.populate('eventId', 'title date location status')

    res.json({
      message: 'Registration cancelled.',
      confirmation: {
        status: 'cancelled',
        eventTitle: registration.eventId ? registration.eventId.title : '',
      },
      registration,
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Cancel failed' })
  }
})

router.get('/mine', protect, async (req, res) => {
  try {
    const registrations = await Registration.find({ userId: req.user._id })
      .populate('eventId', 'title date location status capacity registrationDeadline')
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
      .populate('userId', 'name email phone role')
      .sort({ registeredAt: -1 })

    const [confirmed, pending, waitlisted, cancelled] = await Promise.all([
      Registration.countDocuments({ eventId: event._id, status: 'confirmed' }),
      Registration.countDocuments({ eventId: event._id, status: 'pending' }),
      Registration.countDocuments({ eventId: event._id, status: 'waitlisted' }),
      Registration.countDocuments({ eventId: event._id, status: 'cancelled' }),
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

    registration.status = status
    await registration.save()
    await registration.populate('userId', 'name email phone')
    await registration.populate('eventId', 'title')

    res.json({ message: 'Registration status updated', registration })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update registration status' })
  }
})

module.exports = router
