const express = require('express')
const Notification = require('../models/Notification')
const { protect } = require('../middleware/auth')

const router = express.Router()

router.use(protect)

router.get('/', async function (req, res) {
  try {
    var limit = parseInt(req.query.limit, 10)
    if (!limit || limit < 1 || limit > 100) limit = 50
    var notifications = await Notification.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
    res.json({ notifications: notifications })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to load notifications' })
  }
})

router.get('/unread-count', async function (req, res) {
  try {
    var unread = await Notification.countDocuments({
      userId: req.user._id,
      read: false,
    })
    res.json({ unread: unread })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to count unread' })
  }
})

router.post('/read-all', async function (req, res) {
  try {
    await Notification.updateMany(
      { userId: req.user._id, read: false },
      { $set: { read: true } }
    )
    res.json({ message: 'All marked read' })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to mark all read' })
  }
})

router.post('/:id/read', async function (req, res) {
  try {
    var n = await Notification.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: { read: true } },
      { new: true }
    )
    if (!n) {
      return res.status(404).json({ message: 'Notification not found' })
    }
    res.json({ notification: n })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Failed to mark read' })
  }
})

module.exports = router
