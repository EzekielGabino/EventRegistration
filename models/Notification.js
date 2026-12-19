const mongoose = require('mongoose')

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    body: {
      type: String,
      default: '',
      trim: true,
      maxlength: 1000,
    },
    link: {
      type: String,
      default: '',
      trim: true,
    },
    type: {
      type: String,
      enum: [
        'registration',
        'waitlist',
        'announcement',
        'system',
        'event',
      ],
      default: 'system',
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    meta: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
  },
  { timestamps: true }
)

notificationSchema.index({ userId: 1, createdAt: -1 })
notificationSchema.index({ userId: 1, read: 1 })

notificationSchema.statics.notify = async function (userId, payload) {
  if (!userId || !payload || !payload.title) return null
  try {
    return await this.create({
      userId: userId,
      title: payload.title,
      body: payload.body || '',
      link: payload.link || '',
      type: payload.type || 'system',
      meta: payload.meta || {},
    })
  } catch (err) {
    console.log('Notification.create failed', err.message)
    return null
  }
}

module.exports = mongoose.model('Notification', notificationSchema)
