const mongoose = require('mongoose')

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    actorEmail: { type: String, default: '' },
    action: { type: String, required: true, trim: true },
    targetType: { type: String, default: '', trim: true },
    targetId: { type: String, default: '' },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
)

auditLogSchema.index({ createdAt: -1 })
auditLogSchema.index({ actorId: 1, createdAt: -1 })

module.exports = mongoose.model('AuditLog', auditLogSchema)
