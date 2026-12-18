const mongoose = require('mongoose')

const sessionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    startTime: { type: String, default: '', trim: true },
    endTime: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    speaker: { type: String, default: '', trim: true },
  },
  { _id: true }
)

const speakerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    role: { type: String, default: '', trim: true },
    bio: { type: String, default: '', trim: true },
  },
  { _id: true }
)

const eventSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    date: { type: Date, required: true },
    location: { type: String, required: true, trim: true },
    capacity: { type: Number, required: true, min: 1 },
    registrationDeadline: { type: Date, required: true },
    image: { type: String, default: '', trim: true },
    organizerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'cancelled', 'completed'],
      default: 'draft',
    },
    ticketPrice: {
      type: Number,
      default: 0,
      min: 0,
    },
    currency: {
      type: String,
      default: 'USD',
      trim: true,
    },
    sessions: { type: [sessionSchema], default: [] },
    speakers: { type: [speakerSchema], default: [] },
    gallery: {
      type: [{ type: String, trim: true }],
      default: [],
    },
    coHostIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
  },
  { timestamps: true }
)

module.exports = mongoose.model('Event', eventSchema)
