const mongoose = require('mongoose')

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, default: '', trim: true, maxlength: 500 },
    link: { type: String, default: '', trim: true },
    type: {
      type: String,
      enum: [
        'registration',
        'cancellation',
        'waitlist',
        'event_update',
        'announcement',
        'system',
        'favorite',
      ],
      default: 'system',
    },
    read: { type: Boolean, default: false },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
)

notificationSchema.index({ userId: 1, createdAt: -1 })
notificationSchema.index({ userId: 1, read: 1 })

module.exports = mongoose.model('Notification', notificationSchema)
