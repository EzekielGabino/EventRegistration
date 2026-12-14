const express = require('express')
const User = require('../models/User')
const Event = require('../models/Event')
const Registration = require('../models/Registration')
const { protect, authorize } = require('../middleware/auth')

const router = express.Router()

router.use(protect)

router.get('/', async (req, res) => {
  const role = req.user.role
  let stats = {}

  if (role === 'admin') {
    const [users, organizers, participants, events, registrations] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'organizer' }),
      User.countDocuments({ role: 'participant' }),
      Event.countDocuments(),
      Registration.countDocuments(),
    ])
    stats = {
      totalUsers: users,
      organizers,
      participants,
      events,
      registrations,
    }
  } else if (role === 'organizer') {
    const myEventIds = await Event.find({ organizerId: req.user._id }).distinct('_id')
    const [myEvents, published, totalRegistrations] = await Promise.all([
      Event.countDocuments({ organizerId: req.user._id }),
      Event.countDocuments({ organizerId: req.user._id, status: 'published' }),
      Registration.countDocuments({ eventId: { $in: myEventIds } }),
    ])
    stats = {
      myEvents,
      published,
      totalRegistrations,
    }
  } else {
    const [upcomingRegistrations, pastRegistrations] = await Promise.all([
      Registration.countDocuments({
        userId: req.user._id,
        status: { $in: ['pending', 'confirmed', 'waitlisted'] },
      }),
      Registration.countDocuments({
        userId: req.user._id,
        status: 'cancelled',
      }),
    ])
    stats = {
      upcomingRegistrations,
      pastRegistrations,
    }
  }

  res.json({
    message: 'Dashboard',
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
    stats,
  })
})

router.get('/admin', authorize('admin'), async (req, res) => {
  const users = await User.find().select('-password').sort({ createdAt: -1 }).limit(20)
  res.json({
    message: 'Admin dashboard',
    stats: {
      totalUsers: await User.countDocuments(),
      admins: await User.countDocuments({ role: 'admin' }),
      organizers: await User.countDocuments({ role: 'organizer' }),
      participants: await User.countDocuments({ role: 'participant' }),
      events: await Event.countDocuments(),
      registrations: await Registration.countDocuments(),
    },
    recentUsers: users,
  })
})

router.get('/organizer', authorize('organizer', 'admin'), async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { organizerId: req.user._id }
  const events = await Event.find(filter).sort({ date: -1 }).limit(20)
  res.json({
    message: 'Organizer dashboard',
    user: req.user.name,
    events,
  })
})

router.get('/participant', authorize('participant', 'admin'), async (req, res) => {
  const registrations = await Registration.find({ userId: req.user._id })
    .populate('eventId', 'title date location status')
    .sort({ registeredAt: -1 })
    .limit(20)
  res.json({
    message: 'Participant dashboard',
    user: req.user.name,
    registrations,
  })
})

module.exports = router
