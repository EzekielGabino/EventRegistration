const fs = require('fs')
const path = require('path')
const bcrypt = require('bcryptjs')
const User = require('../models/User')
const Event = require('../models/Event')
const Registration = require('../models/Registration')

const SEED_MARKER_EMAIL = 'seed-admin1@example.com'
const PASSWORD_PLAIN = 'Password1'
const ACCOUNTS_FILE = path.join(__dirname, '../seed-accounts.txt')

async function clearSeedData() {
  const seedUsers = await User.find({ email: { $regex: /^seed-/i } }).select('_id')
  const ids = seedUsers.map((u) => u._id)
  if (ids.length) {
    const events = await Event.find({ organizerId: { $in: ids } }).select('_id')
    const eventIds = events.map((e) => e._id)
    if (eventIds.length) {
      await Registration.deleteMany({ eventId: { $in: eventIds } })
      await Event.deleteMany({ _id: { $in: eventIds } })
    }
    await Registration.deleteMany({ userId: { $in: ids } })
    await User.deleteMany({ _id: { $in: ids } })
  }
}

async function seedIfNeeded() {
  try {
    const SEED_VERSION = '2026-12-17-v2'
    const versionPath = path.join(__dirname, '.seed-version')
    let previousVersion = ''
    try {
      previousVersion = fs.readFileSync(versionPath, 'utf8').trim()
    } catch (e) {}

    const forceEnv = process.env.SEED_FORCE === '1' || process.env.SEED_FORCE === 'true'
    const needsReset = forceEnv || previousVersion !== SEED_VERSION
    const existing = await User.findOne({ email: SEED_MARKER_EMAIL })

    if (existing && !needsReset) {
      console.log('Seed data already present (version ' + SEED_VERSION + '), skipping')
      return
    }

    if (existing || needsReset) {
      console.log('Clearing previous seed data for version ' + SEED_VERSION + '...')
      await clearSeedData()
    }

    console.log('Seeding demo data...')
    const password = await bcrypt.hash(PASSWORD_PLAIN, 10)
    const now = new Date()
    const days = (n) => new Date(now.getTime() + n * 24 * 60 * 60 * 1000)

    const admins = []
    const organizers = []
    const participants = []

    for (let i = 1; i <= 3; i++) {
      admins.push(
        await User.create({
          name: 'Seed Admin ' + i,
          email: i === 1 ? SEED_MARKER_EMAIL : 'seed-admin' + i + '@example.com',
          password,
          role: 'admin',
          status: 'active',
          phone: '555-010' + i,
        })
      )
    }

    for (let i = 1; i <= 4; i++) {
      organizers.push(
        await User.create({
          name: 'Seed Organizer ' + i,
          email: 'seed-organizer' + i + '@example.com',
          password,
          role: 'organizer',
          status: 'active',
          phone: '555-020' + i,
        })
      )
    }

    for (let i = 1; i <= 8; i++) {
      participants.push(
        await User.create({
          name: 'Seed Participant ' + i,
          email: 'seed-participant' + i + '@example.com',
          password,
          role: 'participant',
          status: i === 8 ? 'suspended' : 'active',
          phone: '555-030' + i,
        })
      )
    }

    const eventDefs = [
      {
        title: 'Community Tech Meetup',
        description: 'Monthly tech talks and networking for local builders. Bring a laptop if you want to follow along with demos.',
        date: days(14),
        location: 'Rosales Community Hall, Rosales',
        capacity: 40,
        registrationDeadline: days(12),
        status: 'published',
        organizerId: organizers[0]._id,
        speakers: [
          { name: 'Alex Rivera', role: 'Staff Engineer', bio: 'Works on developer tools and open source.' },
          { name: 'Mina Cho', role: 'Product Designer', bio: 'Focuses on accessible product design.' },
        ],
        sessions: [
          { title: 'Doors & networking', startTime: '18:00', endTime: '18:20', description: 'Check-in and meet other attendees.', speaker: '' },
          { title: 'Lightning talks', startTime: '18:20', endTime: '19:10', description: 'Three short talks from the community.', speaker: 'Alex Rivera' },
          { title: 'Design critique corner', startTime: '19:10', endTime: '19:40', description: 'Optional small-group feedback.', speaker: 'Mina Cho' },
        ],
      },
      {
        title: 'Weekend Design Workshop',
        description: 'Hands-on UI design exercises for beginners. Materials provided.',
        date: days(21),
        location: 'Creative Studio B, Downtown',
        capacity: 20,
        registrationDeadline: days(18),
        status: 'published',
        organizerId: organizers[0]._id,
        speakers: [{ name: 'Jordan Blake', role: 'Workshop lead', bio: 'Teaches practical Figma workflows.' }],
        sessions: [
          { title: 'Foundations', startTime: '09:00', endTime: '10:30', speaker: 'Jordan Blake', description: 'Layout, type, and color basics.' },
          { title: 'Build a landing page', startTime: '10:45', endTime: '12:30', speaker: 'Jordan Blake', description: 'Guided exercise.' },
        ],
      },
      {
        title: 'Campus Career Fair',
        description: 'Meet employers and explore internship opportunities across engineering, design, and ops.',
        date: days(30),
        location: 'Main Campus Gym, University Ave',
        capacity: 120,
        registrationDeadline: days(28),
        status: 'published',
        organizerId: organizers[1]._id,
        speakers: [
          { name: 'Priya Nair', role: 'Career Services', bio: 'Coordinates employer partnerships.' },
        ],
        sessions: [
          { title: 'Opening remarks', startTime: '10:00', endTime: '10:20', speaker: 'Priya Nair', description: '' },
          { title: 'Booth hours', startTime: '10:20', endTime: '15:00', speaker: '', description: 'Walk the floor and talk to recruiters.' },
        ],
      },
      {
        title: 'Open Source Hack Night',
        description: 'Contribute to open source projects in a friendly setting. Mentors on site.',
        date: days(7),
        location: 'Downtown Coworking, 2nd Floor',
        capacity: 25,
        registrationDeadline: days(5),
        status: 'published',
        organizerId: organizers[1]._id,
        speakers: [{ name: 'Chris Okonkwo', role: 'Maintainer', bio: 'Long-time open source contributor.' }],
        sessions: [
          { title: 'Project intros', startTime: '19:00', endTime: '19:20', speaker: 'Chris Okonkwo', description: '' },
          { title: 'Hack time', startTime: '19:20', endTime: '21:30', speaker: '', description: 'Pair up or work solo.' },
        ],
      },
      {
        title: 'Neighborhood Cleanup Day',
        description: 'Volunteer event to clean parks and sidewalks. Gloves provided.',
        date: days(10),
        location: 'Riverside Park Entrance',
        capacity: 50,
        registrationDeadline: days(8),
        status: 'published',
        organizerId: organizers[2]._id,
        speakers: [],
        sessions: [
          { title: 'Briefing', startTime: '07:30', endTime: '07:45', speaker: '', description: 'Safety and team assignments.' },
          { title: 'Cleanup shifts', startTime: '07:45', endTime: '11:00', speaker: '', description: '' },
        ],
      },
      {
        title: 'Product Demo Day (Draft)',
        description: 'Internal dry-run for product demos. Not public yet.',
        date: days(45),
        location: 'HQ Conference Room',
        capacity: 15,
        registrationDeadline: days(40),
        status: 'draft',
        organizerId: organizers[2]._id,
        speakers: [{ name: 'Seed Organizer 3', role: 'Host', bio: '' }],
        sessions: [],
      },
      {
        title: 'Past City Cleanup',
        description: 'Completed neighborhood cleanup day.',
        date: days(-12),
        location: 'Riverside Park',
        capacity: 50,
        registrationDeadline: days(-14),
        status: 'completed',
        organizerId: organizers[3]._id,
        speakers: [],
        sessions: [],
      },
      {
        title: 'Startup Pitch Night',
        description: 'Early-stage founders pitch to local mentors. Audience Q&A after each pitch.',
        date: days(3),
        location: 'Innovation Hub Auditorium',
        capacity: 8,
        registrationDeadline: days(2),
        status: 'published',
        organizerId: organizers[3]._id,
        speakers: [
          { name: 'Sam Ortiz', role: 'MC', bio: 'Runs the local founder community.' },
          { name: 'Lee Park', role: 'Mentor', bio: 'Angel investor and operator.' },
        ],
        sessions: [
          { title: 'Welcome', startTime: '17:30', endTime: '17:45', speaker: 'Sam Ortiz', description: '' },
          { title: 'Pitches', startTime: '17:45', endTime: '19:15', speaker: '', description: 'Five-minute pitches + feedback.' },
        ],
      },
    ]

    const events = []
    for (const def of eventDefs) {
      events.push(await Event.create(def))
    }

    // Mix of statuses, notes, check-ins; leave some participants unregistered
    const regPlans = [
      { event: events[0], user: participants[0], status: 'confirmed', notes: 'Vegetarian meal preferred' },
      { event: events[0], user: participants[1], status: 'confirmed', notes: '' },
      { event: events[0], user: participants[2], status: 'pending', notes: 'Will arrive 15 minutes late' },
      { event: events[0], user: participants[3], status: 'waitlisted', notes: '' },
      { event: events[1], user: participants[0], status: 'confirmed', notes: 'Need aisle seating' },
      { event: events[1], user: participants[4], status: 'confirmed', notes: '' },
      { event: events[1], user: participants[5], status: 'waitlisted', notes: 'First time attendee' },
      { event: events[2], user: participants[1], status: 'confirmed', notes: '' },
      { event: events[2], user: participants[2], status: 'confirmed', notes: 'Looking for design internships' },
      { event: events[2], user: participants[6], status: 'cancelled', notes: '' },
      { event: events[3], user: participants[3], status: 'confirmed', notes: 'Bringing a laptop' },
      { event: events[3], user: participants[4], status: 'confirmed', notes: '' },
      { event: events[3], user: participants[5], status: 'pending', notes: '' },
      { event: events[4], user: participants[0], status: 'confirmed', notes: '' },
      { event: events[4], user: participants[6], status: 'confirmed', notes: 'Can help with setup' },
      { event: events[6], user: participants[0], status: 'confirmed', checkedIn: true, notes: '' },
      { event: events[6], user: participants[1], status: 'confirmed', checkedIn: true, notes: '' },
      { event: events[6], user: participants[2], status: 'confirmed', checkedIn: false, notes: '' },
      // Fill pitch night almost to capacity for waitlist demo
      { event: events[7], user: participants[0], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[1], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[2], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[3], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[4], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[5], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[6], status: 'confirmed', notes: '' },
      { event: events[7], user: participants[7], status: 'confirmed', notes: 'Account suspended user should not login' },
      { event: events[7], user: participants[3], status: 'waitlisted', notes: 'dup skip' }, // will fail unique - skip pattern
    ]

    const seen = new Set()
    for (const plan of regPlans) {
      const key = String(plan.event._id) + ':' + String(plan.user._id)
      if (seen.has(key)) continue
      seen.add(key)
      try {
        await Registration.create({
          eventId: plan.event._id,
          userId: plan.user._id,
          status: plan.status,
          notes: plan.notes || '',
          checkedIn: !!plan.checkedIn,
          checkedInAt: plan.checkedIn ? new Date() : null,
        })
      } catch (e) {
        // ignore duplicate plan mistakes
      }
    }

    // Write accounts file
    const lines = []
    lines.push('Gatherly seed accounts')
    lines.push('Generated: ' + new Date().toISOString())
    lines.push('Password for all accounts below: ' + PASSWORD_PLAIN)
    lines.push('')
    lines.push('=== ADMINS ===')
    admins.forEach((u) => lines.push(u.email + '  |  ' + u.name + '  |  role=admin  |  status=' + u.status))
    lines.push('')
    lines.push('=== ORGANIZERS ===')
    organizers.forEach((u) => lines.push(u.email + '  |  ' + u.name + '  |  role=organizer  |  status=' + u.status))
    lines.push('')
    lines.push('=== PARTICIPANTS ===')
    participants.forEach((u) => lines.push(u.email + '  |  ' + u.name + '  |  role=participant  |  status=' + u.status))
    lines.push('')
    lines.push('Notes:')
    lines.push('- seed-participant8@example.com is suspended (cannot log in).')
    lines.push('- Startup Pitch Night is near capacity to demo waitlist behavior.')
    lines.push('- Several events include agenda sessions and speakers.')
    lines.push('- Set SEED_FORCE=1 before starting the server to wipe and re-seed.')
    fs.writeFileSync(ACCOUNTS_FILE, lines.join('\n'), 'utf8')

    fs.writeFileSync(versionPath, SEED_VERSION, 'utf8')
    console.log('Seed complete. Accounts written to seed-accounts.txt')
    console.log('Demo password for all seed users: ' + PASSWORD_PLAIN)
  } catch (err) {
    console.log('Seed error:', err.message || err)
  }
}

module.exports = seedIfNeeded
