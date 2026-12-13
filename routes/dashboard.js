const express = require('express')
const User = require('../models/User')
const { protect, authorize } = require('../middleware/auth')

const router = express.Router()

router.use(protect)

router.get('/', async (req, res) => {
  const role = req.user.role
  let stats = {}

  if (role === 'admin') {
    const [users, organizers, participants] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'organizer' }),
      User.countDocuments({ role: 'participant' }),
    ])
    stats = {
      totalUsers: users,
      organizers,
      participants,
      events: 0,
      registrations: 0,
    }
  } else if (role === 'organizer') {
    stats = {
      myEvents: 0,
      published: 0,
      totalRegistrations: 0,
    }
  } else {
    stats = {
      upcomingRegistrations: 0,
      pastRegistrations: 0,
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
    },
    recentUsers: users,
  })
})

router.get('/organizer', authorize('organizer', 'admin'), (req, res) => {
  res.json({
    message: 'Organizer dashboard',
    user: req.user.name,
    events: [],
    note: 'Event module comes next',
  })
})

router.get('/participant', authorize('participant', 'admin'), (req, res) => {
  res.json({
    message: 'Participant dashboard',
    user: req.user.name,
    registrations: [],
    note: 'Registration module comes next',
  })
})

module.exports = router
