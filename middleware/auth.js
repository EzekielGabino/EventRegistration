const jwt = require('jsonwebtoken')
const User = require('../models/User')

const JWT_SECRET = process.env.JWT_SECRET || 'eventreg-dev-secret-change-me'
const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
}

function signToken(user) {
  return jwt.sign(
    { id: user._id, role: user.role, email: user.email },
    JWT_SECRET,
    { expiresIn: '7d' }
  )
}

function setTokenCookie(res, token) {
  res.cookie('token', token, COOKIE_OPTS)
}

function clearTokenCookie(res) {
  res.clearCookie('token', { path: '/' })
}

function extractToken(req) {
  // Prefer httpOnly cookie (source of truth for page sessions)
  if (req.cookies && req.cookies.token) {
    return req.cookies.token
  }
  const auth = req.headers.authorization
  if (auth && auth.startsWith('Bearer ')) {
    return auth.slice(7)
  }
  return null
}

async function protect(req, res, next) {
  try {
    const token = extractToken(req)
    if (!token) {
      return res.status(401).json({ message: 'Not authenticated' })
    }

    const decoded = jwt.verify(token, JWT_SECRET)
    const user = await User.findById(decoded.id).select('-password')
    if (!user || user.status !== 'active') {
      return res.status(401).json({ message: 'User not found or suspended' })
    }

    req.user = user
    next()
  } catch (err) {
    return res.status(401).json({ message: 'Invalid or expired token' })
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'Forbidden for this role' })
    }
    next()
  }
}

async function loadUser(req, res, next) {
  try {
    const token = extractToken(req)
    if (!token) {
      res.locals.user = null
      return next()
    }
    const decoded = jwt.verify(token, JWT_SECRET)
    const user = await User.findById(decoded.id).select('-password')
    if (!user || user.status !== 'active') {
      res.locals.user = null
      return next()
    }
    req.user = user
    res.locals.user = {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      phone: user.phone || '',
      avatar: user.avatar || '',
    }
    next()
  } catch (err) {
    res.locals.user = null
    next()
  }
}

function requirePageAuth(req, res, next) {
  if (!req.user) {
    return res.redirect('/login')
  }
  next()
}

function requirePageRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.redirect('/login')
    }
    next()
  }
}

module.exports = {
  signToken,
  protect,
  authorize,
  JWT_SECRET,
  setTokenCookie,
  clearTokenCookie,
  loadUser,
  requirePageAuth,
  requirePageRole,
}
