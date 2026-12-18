const express = require('express')
const bcrypt = require('bcryptjs')
const User = require('../models/User')
const Event = require('../models/Event')
const Registration = require('../models/Registration')
const { writeAudit } = require('../utils/notify')
const { protect, authorize } = require('../middleware/auth')

const router = express.Router()

router.use(protect)
router.use(authorize('admin'))

router.get('/stats', async (req, res) => {
  try {
    const [
      totalUsers,
      admins,
      organizers,
      participants,
      activeUsers,
      suspendedUsers,
      events,
      draftEvents,
      publishedEvents,
      cancelledEvents,
      completedEvents,
      registrations,
      confirmedRegs,
      pendingRegs,
      waitlistedRegs,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ role: 'organizer' }),
      User.countDocuments({ role: 'participant' }),
      User.countDocuments({ status: 'active' }),
      User.countDocuments({ status: 'suspended' }),
      Event.countDocuments(),
      Event.countDocuments({ status: 'draft' }),
      Event.countDocuments({ status: 'published' }),
      Event.countDocuments({ status: 'cancelled' }),
      Event.countDocuments({ status: 'completed' }),
      Registration.countDocuments(),
      Registration.countDocuments({ status: 'confirmed' }),
      Registration.countDocuments({ status: 'pending' }),
      Registration.countDocuments({ status: 'waitlisted' }),
    ])

    res.json({
      stats: {
        totalUsers,
        admins,
        organizers,
        participants,
        activeUsers,
        suspendedUsers,
        events,
        draftEvents,
        publishedEvents,
        cancelledEvents,
        completedEvents,
        registrations,
        confirmedRegs,
        pendingRegs,
        waitlistedRegs,
      },
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to load stats' })
  }
})

router.get('/users', async (req, res) => {
  try {
    const filter = {}
    if (req.query.role) filter.role = req.query.role
    if (req.query.status) filter.status = req.query.status
    if (req.query.keyword) {
      const kw = String(req.query.keyword).trim()
      filter.$or = [
        { name: { $regex: kw, $options: 'i' } },
        { email: { $regex: kw, $options: 'i' } },
      ]
    }
    const users = await User.find(filter).select('-password').sort({ createdAt: -1 })
    res.json({ users })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to list users' })
  }
})

router.post('/users', async (req, res) => {
  try {
    const { name, email, password, role, phone, status } = req.body
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'name, email, and password are required' })
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' })
    }
    const assignedRole = ['admin', 'organizer', 'participant'].includes(role)
      ? role
      : 'participant'
    const assignedStatus = status === 'suspended' ? 'suspended' : 'active'

    const existing = await User.findOne({ email: String(email).toLowerCase().trim() })
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' })
    }

    const hash = await bcrypt.hash(password, 10)
    const user = await User.create({
      name: String(name).trim(),
      email: String(email).toLowerCase().trim(),
      password: hash,
      role: assignedRole,
      status: assignedStatus,
      phone: phone ? String(phone).trim() : '',
    })

    res.status(201).json({
      message: 'User created',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: user.phone,
      },
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to create user' })
  }
})

router.put('/users/:id', async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    const { name, email, password, role, phone, status } = req.body

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Name is required' })
      }
      user.name = String(name).trim()
    }

    if (email !== undefined) {
      const nextEmail = String(email).toLowerCase().trim()
      if (!nextEmail) {
        return res.status(400).json({ message: 'Email is required' })
      }
      const taken = await User.findOne({ email: nextEmail, _id: { $ne: user._id } })
      if (taken) {
        return res.status(409).json({ message: 'Email already in use' })
      }
      user.email = nextEmail
    }

    if (role !== undefined) {
      if (!['admin', 'organizer', 'participant'].includes(role)) {
        return res.status(400).json({ message: 'invalid role' })
      }
      if (String(user._id) === String(req.user._id) && role !== 'admin') {
        return res.status(400).json({ message: 'Cannot remove your own admin role' })
      }
      user.role = role
    }

    if (status !== undefined) {
      if (!['active', 'suspended'].includes(status)) {
        return res.status(400).json({ message: 'invalid status' })
      }
      if (String(user._id) === String(req.user._id) && status === 'suspended') {
        return res.status(400).json({ message: 'Cannot suspend your own account' })
      }
      user.status = status
    }

    if (phone !== undefined) {
      user.phone = String(phone).trim()
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' })
      }
      user.password = await bcrypt.hash(password, 10)
    }

    await user.save()
    res.json({
      message: 'User updated',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: user.phone,
      },
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update user' })
  }
})

router.post('/users/:id/suspend', async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'Cannot suspend your own account' })
    }
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { status: 'suspended' },
      { new: true }
    ).select('-password')
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }
    await writeAudit(req.user, 'user.suspend', 'User', req.params.id, {})
    res.json({ message: 'User suspended', user })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to suspend user' })
  }
})

router.post('/users/:id/reactivate', async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { status: 'active' },
      { new: true }
    ).select('-password')
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }
    await writeAudit(req.user, 'user.reactivate', 'User', req.params.id, {})
    res.json({ message: 'User reactivated', user })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to reactivate user' })
  }
})

router.delete('/users/:id', async (req, res) => {
  try {
    if (String(req.params.id) === String(req.user._id)) {
      return res.status(400).json({ message: 'Cannot delete your own account' })
    }
    const user = await User.findByIdAndDelete(req.params.id)
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }
    await Registration.deleteMany({ userId: user._id })
    res.json({ message: 'User deleted' })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to delete user' })
  }
})

router.get('/events', async (req, res) => {
  try {
    const filter = {}
    if (req.query.status) {
      filter.status = req.query.status
    }
    if (req.query.keyword) {
      const kw = String(req.query.keyword).trim()
      filter.$or = [
        { title: { $regex: kw, $options: 'i' } },
        { location: { $regex: kw, $options: 'i' } },
      ]
    }
    const events = await Event.find(filter)
      .populate('organizerId', 'name email')
      .sort({ createdAt: -1 })

    const counts = {
      all: await Event.countDocuments(),
      draft: await Event.countDocuments({ status: 'draft' }),
      published: await Event.countDocuments({ status: 'published' }),
      cancelled: await Event.countDocuments({ status: 'cancelled' }),
      completed: await Event.countDocuments({ status: 'completed' }),
    }

    res.json({ events, counts })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to list events' })
  }
})

router.post('/events/:id/approve', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    event.status = 'published'
    await event.save()
    res.json({ message: 'Event approved and published', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to approve event' })
  }
})

router.post('/events/:id/reject', async (req, res) => {
  try {
    const event = await Event.findById(req.params.id)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    event.status = 'draft'
    await event.save()
    res.json({ message: 'Event rejected (set to draft)', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to reject event' })
  }
})

router.patch('/events/:id/status', async (req, res) => {
  try {
    const { status } = req.body
    if (!['draft', 'published', 'cancelled', 'completed'].includes(status)) {
      return res.status(400).json({ message: 'invalid status' })
    }
    const event = await Event.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    )
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    res.json({ message: 'Event status updated', event })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to update event status' })
  }
})

router.delete('/events/:id', async (req, res) => {
  try {
    const event = await Event.findByIdAndDelete(req.params.id)
    if (!event) {
      return res.status(404).json({ message: 'Event not found' })
    }
    await Registration.deleteMany({ eventId: event._id })
    res.json({ message: 'Event deleted' })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to delete event' })
  }
})

module.exports = router
