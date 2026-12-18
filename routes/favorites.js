const express = require('express')
const Favorite = require('../models/Favorite')
const Event = require('../models/Event')
const { protect } = require('../middleware/auth')
const { notifyUser } = require('../utils/notify')

const router = express.Router()

router.get('/', protect, async (req, res) => {
  try {
    const favs = await Favorite.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('eventId')
      .lean()
    res.json({
      favorites: favs.filter((f) => f.eventId),
    })
  } catch (err) {
    res.status(500).json({ message: 'Failed to load favorites' })
  }
})

router.post('/:eventId', protect, async (req, res) => {
  try {
    const event = await Event.findById(req.params.eventId)
    if (!event || event.status !== 'published') {
      return res.status(404).json({ message: 'Event not found' })
    }
    const fav = await Favorite.findOneAndUpdate(
      { userId: req.user._id, eventId: event._id },
      { $setOnInsert: { userId: req.user._id, eventId: event._id } },
      { upsert: true, new: true }
    )
    res.status(201).json({ message: 'Saved to favorites', favorite: fav })
  } catch (err) {
    if (err && err.code === 11000) {
      return res.json({ message: 'Already favorited' })
    }
    res.status(500).json({ message: 'Failed to favorite' })
  }
})

router.delete('/:eventId', protect, async (req, res) => {
  try {
    await Favorite.deleteOne({
      userId: req.user._id,
      eventId: req.params.eventId,
    })
    res.json({ message: 'Removed from favorites' })
  } catch (err) {
    res.status(500).json({ message: 'Failed to remove favorite' })
  }
})

module.exports = router
