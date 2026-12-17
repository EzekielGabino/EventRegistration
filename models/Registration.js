const mongoose = require('mongoose')
const crypto = require('crypto')

const registrationSchema = new mongoose.Schema(
  {
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled', 'waitlisted'],
      default: 'pending',
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 500,
    },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
    checkedIn: {
      type: Boolean,
      default: false,
    },
    checkedInAt: {
      type: Date,
      default: null,
    },
    checkInCode: {
      type: String,
      unique: true,
      sparse: true,
    },
    paymentStatus: {
      type: String,
      enum: ['not_required', 'pending', 'paid', 'refunded'],
      default: 'not_required',
    },
    amountDue: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
)

registrationSchema.index({ eventId: 1, userId: 1 }, { unique: true })
registrationSchema.index({ checkInCode: 1 })
registrationSchema.index({ eventId: 1, status: 1, registeredAt: 1 })

registrationSchema.pre('save', function (next) {
  if (!this.checkInCode) {
    this.checkInCode = crypto.randomBytes(6).toString('hex').toUpperCase()
  }
  next()
})

module.exports = mongoose.model('Registration', registrationSchema)
