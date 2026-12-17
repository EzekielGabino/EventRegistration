const mongoose = require('mongoose')

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true, minlength: 6 },
    role: {
      type: String,
      enum: ['admin', 'organizer', 'participant'],
      default: 'participant',
    },
    status: {
      type: String,
      enum: ['active', 'suspended'],
      default: 'active',
    },
    phone: { type: String, default: '' },
    avatar: { type: String, default: '', trim: true },
  },
  { timestamps: true }
)

module.exports = mongoose.model('User', userSchema)
