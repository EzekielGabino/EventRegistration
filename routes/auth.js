const express = require('express')
const bcrypt = require('bcryptjs')
const User = require('../models/User')
const {
  signToken,
  protect,
  setTokenCookie,
  clearTokenCookie,
} = require('../middleware/auth')

const router = express.Router()

function publicUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
    phone: user.phone || '',
    avatar: user.avatar || '',
  }
}

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role, phone } = req.body

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'name, email, and password are required' })
    }

    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' })
    }

    const existing = await User.findOne({ email: email.toLowerCase() })
    if (existing) {
      return res.status(409).json({ message: 'Email already registered' })
    }

    let assignedRole = 'participant'
    if (role && ['admin', 'organizer', 'participant'].includes(role)) {
      assignedRole = role
    }

    const hash = await bcrypt.hash(password, 10)
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      password: hash,
      role: assignedRole,
      phone: phone || '',
    })

    const token = signToken(user)
    setTokenCookie(res, token)
    res.status(201).json({
      message: 'Registered',
      token,
      user: publicUser(user),
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Registration failed' })
  }
})

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) {
      return res.status(400).json({ message: 'email and password are required' })
    }

    const user = await User.findOne({ email: email.toLowerCase() })
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }

    if (user.status !== 'active') {
      return res.status(403).json({ message: 'Account is suspended' })
    }

    const match = await bcrypt.compare(password, user.password)
    if (!match) {
      return res.status(401).json({ message: 'Invalid email or password' })
    }

    const token = signToken(user)
    setTokenCookie(res, token)
    res.json({
      message: 'Logged in',
      token,
      user: publicUser(user),
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Login failed' })
  }
})

router.post('/logout', (req, res) => {
  clearTokenCookie(res)
  res.json({ message: 'Logged out' })
})


const path = require('path')
const fs = require('fs')
const multer = require('multer')

const avatarsDir = path.join(__dirname, '../public/uploads/avatars')
if (!fs.existsSync(avatarsDir)) {
  fs.mkdirSync(avatarsDir, { recursive: true })
}

const avatarStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, avatarsDir)
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg'
    const safeExt = ['.jpg', '.jpeg', '.png', '.gif', '.webp'].includes(ext) ? ext : '.jpg'
    cb(null, 'avatar-' + req.user._id + '-' + Date.now() + safeExt)
  },
})

const avatarUpload = multer({
  storage: avatarStorage,
  limits: { fileSize: 3 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    if (!file.mimetype || !file.mimetype.startsWith('image/')) {
      return cb(new Error('Only image files are allowed'))
    }
    cb(null, true)
  },
})

router.post('/upload-avatar', protect, function (req, res) {
  avatarUpload.single('avatar')(req, res, async function (err) {
    if (err) {
      return res.status(400).json({ message: err.message || 'Upload failed' })
    }
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided' })
    }
    try {
      const user = await User.findById(req.user._id)
      if (!user) {
        return res.status(404).json({ message: 'User not found' })
      }
      user.avatar = '/uploads/avatars/' + req.file.filename
      await user.save()
      const token = signToken(user)
      setTokenCookie(res, token)
      res.status(201).json({
        message: 'Avatar updated',
        token,
        user: publicUser(user),
        url: user.avatar,
      })
    } catch (e) {
      console.log(e)
      res.status(500).json({ message: 'Avatar upload failed' })
    }
  })
})


router.get('/me', protect, (req, res) => {
  res.json({ user: publicUser(req.user) })
})

router.put('/profile', protect, async (req, res) => {
  try {
    const { name, email, phone, password } = req.body
    const user = await User.findById(req.user._id)
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }

    if (name !== undefined) {
      if (!String(name).trim()) {
        return res.status(400).json({ message: 'Name is required' })
      }
      user.name = String(name).trim()
    }

    if (email !== undefined) {
      const nextEmail = String(email).toLowerCase().trim()
      if (!nextEmail) {
        return res.status(400).json({ message: 'Email is required' })
      }
      const taken = await User.findOne({ email: nextEmail, _id: { $ne: user._id } })
      if (taken) {
        return res.status(409).json({ message: 'Email already in use' })
      }
      user.email = nextEmail
    }

    if (phone !== undefined) {
      user.phone = String(phone).trim()
    }

    if (req.body.avatar !== undefined) {
      user.avatar = String(req.body.avatar || '').trim()
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' })
      }
      user.password = await bcrypt.hash(password, 10)
    }

    await user.save()

    const token = signToken(user)
    setTokenCookie(res, token)
    res.json({
      message: 'Profile updated',
      token,
      user: publicUser(user),
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Profile update failed' })
  }
})

module.exports = router
