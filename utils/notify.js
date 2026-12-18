const Notification = require('../models/Notification')
const AuditLog = require('../models/AuditLog')

async function notifyUser(userId, payload) {
  if (!userId) return null
  try {
    return await Notification.create({
      userId,
      title: String(payload.title || 'Notification').slice(0, 120),
      body: String(payload.body || '').slice(0, 500),
      link: String(payload.link || '').slice(0, 300),
      type: payload.type || 'system',
      meta: payload.meta || {},
    })
  } catch (err) {
    console.log('notifyUser error', err && err.message)
    return null
  }
}

async function notifyMany(userIds, payload) {
  const ids = (userIds || []).filter(Boolean).map(String)
  const unique = [...new Set(ids)]
  const docs = unique.map((id) => ({
    userId: id,
    title: String(payload.title || 'Notification').slice(0, 120),
    body: String(payload.body || '').slice(0, 500),
    link: String(payload.link || '').slice(0, 300),
    type: payload.type || 'system',
    meta: payload.meta || {},
  }))
  if (!docs.length) return []
  try {
    return await Notification.insertMany(docs, { ordered: false })
  } catch (err) {
    console.log('notifyMany error', err && err.message)
    return []
  }
}

async function writeAudit(actor, action, targetType, targetId, meta) {
  try {
    await AuditLog.create({
      actorId: actor && actor._id ? actor._id : null,
      actorEmail: actor && actor.email ? actor.email : '',
      action: String(action || '').slice(0, 120),
      targetType: String(targetType || '').slice(0, 60),
      targetId: targetId != null ? String(targetId) : '',
      meta: meta || {},
    })
  } catch (err) {
    console.log('audit error', err && err.message)
  }
}

module.exports = { notifyUser, notifyMany, writeAudit }
