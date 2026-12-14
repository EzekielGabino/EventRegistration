const express = require('express')
const bcrypt = require('bcryptjs')
const User = require('../models/User')
const { signToken, protect } = require('../middleware/auth')

const router = express.Router()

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
    res.status(201).json({
      message: 'Registered',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: user.phone,
      },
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
    res.json({
      message: 'Logged in',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: user.phone,
      },
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Login failed' })
  }
})

router.get('/me', protect, (req, res) => {
  res.json({ user: req.user })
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

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' })
      }
      user.password = await bcrypt.hash(password, 10)
    }

    await user.save()

    const token = signToken(user)
    res.json({
      message: 'Profile updated',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        status: user.status,
        phone: user.phone,
      },
    })
  } catch (err) {
    console.log(err)
    res.status(500).json({ message: 'Profile update failed' })
  }
})

module.exports = router
