const express = require('express')
const Notification = require('../models/Notification')
const Registration = require('../models/Registration')
const Event = require('../models/Event')
const { protect, authorize } = require('../middleware/auth')
const { notifyMany, writeAudit } = require('../utils/notify')

const router = express.Router()

router.get('/', protect, async (req, res) => {
  try {
    const limit = Math.min(Number(req.query.limit) || 30, 50)
    const items = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
    const unread = await Notification.countDocuments({
      userId: req.user._id,
      read: false,
    })
    res.json({ notifications: items, unread })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to load notifications' })
  }
})

router.get('/unread-count', protect, async (req, res) => {
  try {
    const unread = await Notification.countDocuments({
      userId: req.user._id,
      read: false,
    })
    res.json({ unread })
  } catch (err) {
    res.status(500).json({ unread: 0 })
  }
})

router.post('/read-all', protect, async (req, res) => {
  try {
    await Notification.updateMany(
      { userId: req.user._id, read: false },
      { $set: { read: true } }
    )
    res.json({ message: 'All marked read' })
  } catch (err) {
    res.status(500).json({ message: 'Failed to update' })
  }
})

router.post('/:id/read', protect, async (req, res) => {
  try {
    const n = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { read: true } },
      { new: true }
    )
    if (!n) return res.status(404).json({ message: 'Not found' })
    res.json({ notification: n })
  } catch (err) {
    res.status(500).json({ message: 'Failed to update' })
  }
})

// Organizer announces to all non-cancelled registrants of an event
router.post(
  '/announce',
  protect,
  authorize('organizer', 'admin'),
  async (req, res) => {
    try {
      const eventId = req.body && req.body.eventId
      const title = String((req.body && req.body.title) || '').trim()
      const body = String((req.body && req.body.body) || '').trim()
      if (!eventId || !title) {
        return res.status(400).json({ message: 'eventId and title are required' })
      }

      const event = await Event.findById(eventId)
      if (!event) return res.status(404).json({ message: 'Event not found' })

      const isOwner = String(event.organizerId) === String(req.user._id)
      const isCoHost =
        Array.isArray(event.coHostIds) &&
        event.coHostIds.some((id) => String(id) === String(req.user._id))
      if (!isOwner && !isCoHost && req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Not your event' })
      }

      const regs = await Registration.find({
        eventId: event._id,
        status: { $in: ['confirmed', 'pending', 'waitlisted'] },
      }).select('userId')

      const userIds = regs.map((r) => r.userId)
      await notifyMany(userIds, {
        title: title.slice(0, 120),
        body: body.slice(0, 500),
        link: '/events/' + event._id,
        type: 'announcement',
        meta: { eventId: String(event._id) },
      })

      await writeAudit(req.user, 'event.announce', 'Event', event._id, {
        recipients: userIds.length,
        title,
      })

      res.json({ message: 'Announcement sent', recipients: userIds.length })
    } catch (err) {
      console.log(err)
      res.status(500).json({ message: 'Failed to send announcement' })
    }
  }
)

module.exports = router
