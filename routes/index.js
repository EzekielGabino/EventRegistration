var express = require('express')
var router = express.Router()
var Event = require('../models/Event')
var User = require('../models/User')
var Registration = require('../models/Registration')
const Favorite = require('../models/Favorite')
const AuditLog = require('../models/AuditLog')
const Notification = require('../models/Notification')
var {
  loadUser,
  requirePageAuth,
  requirePageRole,
} = require('../middleware/auth')

router.use(loadUser)

function formatDate(d) {
  if (!d) return ''
  return new Date(d).toLocaleString()
}

function toLocalInput(iso) {
  if (!iso) return ''
  var d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  function pad(n) {
    return String(n).padStart(2, '0')
  }
  return (
    d.getFullYear() +
    '-' +
    pad(d.getMonth() + 1) +
    '-' +
    pad(d.getDate()) +
    'T' +
    pad(d.getHours()) +
    ':' +
    pad(d.getMinutes())
  )
}

router.get('/', function (req, res) {
  res.render('public/index')
})

router.get('/login', function (req, res) {
  if (req.user) return res.redirect('/dashboard')
  res.render('public/login')
})

router.get('/register', function (req, res) {
  if (req.user) return res.redirect('/dashboard')
  res.render('public/register')
})

router.get('/events', async function (req, res) {
  try {
    var q = { status: 'published' }
    var keyword = (req.query.keyword || '').trim()
    var location = (req.query.location || '').trim()
    var when = (req.query.when || '').trim()
    if (keyword) {
      q.$or = [
        { title: { $regex: keyword, $options: 'i' } },
        { description: { $regex: keyword, $options: 'i' } },
        { location: { $regex: keyword, $options: 'i' } },
      ]
    }
    if (location) {
      q.location = { $regex: location, $options: 'i' }
    }
    var now = new Date()
    if (when === 'upcoming') {
      q.date = { $gte: now }
    } else if (when === 'past') {
      q.date = { $lt: now }
    }
    var events = await Event.find(q)
      .populate('organizerId', 'name email avatar')
      .sort({ date: 1 })
      .lean()

    var eventIds = events.map(function (ev) {
      return ev._id
    })
    var activeCounts = {}
    if (eventIds.length) {
      var grouped = await Registration.aggregate([
        {
          $match: {
            eventId: { $in: eventIds },
            status: { $in: ['pending', 'confirmed'] },
          },
        },
        { $group: { _id: '$eventId', count: { $sum: 1 } } },
      ])
      grouped.forEach(function (row) {
        activeCounts[String(row._id)] = row.count
      })
    }
    events.forEach(function (ev) {
      ev.activeRegistrations = activeCounts[String(ev._id)] || 0
    })

    res.render('public/events', {
      events: events,
      filters: { keyword: keyword, location: location, when: when },
      formatDate: formatDate,
    })
  } catch (err) {
    console.log(err)
    res.render('public/events', {
      events: [],
      filters: { keyword: '', location: '', when: '' },
      formatDate: formatDate,
      error: 'Failed to load events',
    })
  }
})


router.get('/calendar', async function (req, res) {
  try {
    var year = parseInt(req.query.year, 10)
    var month = parseInt(req.query.month, 10)
    var now = new Date()
    if (!year || year < 2000 || year > 2100) year = now.getFullYear()
    if (!month || month < 1 || month > 12) month = now.getMonth() + 1

    var start = new Date(year, month - 1, 1)
    var end = new Date(year, month, 1)

    var events = await Event.find({
      status: 'published',
      date: { $gte: start, $lt: end },
    })
      .populate('organizerId', 'name avatar')
      .sort({ date: 1 })
      .lean()

    var byDay = {}
    events.forEach(function (ev) {
      var d = new Date(ev.date)
      var key = d.getDate()
      if (!byDay[key]) byDay[key] = []
      byDay[key].push(ev)
    })

    var prevMonth = month === 1 ? 12 : month - 1
    var prevYear = month === 1 ? year - 1 : year
    var nextMonth = month === 12 ? 1 : month + 1
    var nextYear = month === 12 ? year + 1 : year

    res.render('public/calendar', {
      year: year,
      month: month,
      byDay: byDay,
      events: events,
      prev: { year: prevYear, month: prevMonth },
      next: { year: nextYear, month: nextMonth },
      formatDate: formatDate,
      monthName: start.toLocaleString('en-US', { month: 'long' }),
    })
  } catch (err) {
    console.log(err)
    res.render('public/calendar', {
      year: new Date().getFullYear(),
      month: new Date().getMonth() + 1,
      byDay: {},
      events: [],
      prev: null,
      next: null,
      formatDate: formatDate,
      monthName: '',
      error: 'Failed to load calendar',
    })
  }
})


router.get('/events/:id', async function (req, res) {
  try {
    var event = await Event.findById(req.params.id)
      .populate('organizerId', 'name email avatar')
      .lean()
    if (!event) {
      return res.status(404).render('public/error', {
        message: 'Event not found',
        error: { status: 404 },
      })
    }

    var canView =
      event.status === 'published' ||
      (req.user &&
        (req.user.role === 'admin' ||
          String(event.organizerId._id || event.organizerId) === String(req.user._id)))

    if (!canView) {
      return res.status(404).render('public/error', {
        message: 'Event not found',
        error: { status: 404 },
      })
    }

    var registration = null
    if (req.user) {
      registration = await Registration.findOne({
        eventId: event._id,
        userId: req.user._id,
      })
      if (registration && !registration.checkInCode) {
        registration.checkInCode = require('crypto').randomBytes(6).toString('hex').toUpperCase()
        await registration.save()
      }
      registration = registration ? registration.toObject() : null
    }

    var activeCount = await Registration.countDocuments({
      eventId: event._id,
      status: { $in: ['pending', 'confirmed'] },
    })
    var remainingSeats = Math.max(0, event.capacity - activeCount)
    var isFull = activeCount >= event.capacity

    var attendees = await Registration.find({
      eventId: event._id,
      status: { $in: ['confirmed', 'pending', 'waitlisted'] },
    })
      .populate('userId', 'name avatar role')
      .sort({ registeredAt: 1 })
      .limit(60)
      .lean()

    var isFavorite = false
    if (req.user) {
      var fav = await Favorite.findOne({ userId: req.user._id, eventId: event._id }).lean()
      isFavorite = !!fav
    }

    res.render('public/event', {
      event: event,
      registration: registration,
      formatDate: formatDate,
      remainingSeats: remainingSeats,
      isFull: isFull,
      attendees: attendees,
      isFavorite: isFavorite,
    })
  } catch (err) {
    console.log(err)
    res.status(500).render('public/error', {
      message: 'Failed to load event',
      error: { status: 500 },
    })
  }
})



router.get('/users/:id', async function (req, res) {
  try {
    var profile = await User.findById(req.params.id).select('-password').lean()
    if (!profile) {
      return res.status(404).render('public/error', {
        message: 'User not found',
        error: { status: 404 },
      })
    }
    var hosted = []
    if (profile.role === 'organizer' || profile.role === 'admin') {
      hosted = await Event.find({
        organizerId: profile._id,
        status: 'published',
      })
        .sort({ date: 1 })
        .limit(20)
        .lean()
    }
    var joined = await Registration.find({
      userId: profile._id,
      status: { $in: ['confirmed', 'pending', 'waitlisted'] },
    })
      .populate('eventId', 'title date location status image')
      .sort({ registeredAt: -1 })
      .limit(20)
      .lean()

    res.render('public/profile-public', {
      profile: profile,
      hosted: hosted,
      joined: joined,
      formatDate: formatDate,
    })
  } catch (err) {
    console.log(err)
    res.status(404).render('public/error', {
      message: 'User not found',
      error: { status: 404 },
    })
  }
})

router.get('/hosts/:id', async function (req, res) {
  try {
    var host = await User.findById(req.params.id).select('-password').lean()
    if (!host) {
      return res.status(404).render('public/error', {
        message: 'Host not found',
        error: { status: 404 },
      })
    }
    var events = await Event.find({
      organizerId: host._id,
      status: 'published',
    })
      .sort({ date: 1 })
      .lean()

    res.render('public/host', {
      host: host,
      events: events,
      formatDate: formatDate,
    })
  } catch (err) {
    console.log(err)
    res.status(404).render('public/error', {
      message: 'Host not found',
      error: { status: 404 },
    })
  }
})

router.get('/dashboard', requirePageAuth, async function (req, res) {
  try {
    var role = req.user.role
    var stats = {}

    if (role === 'admin') {
      var counts = await Promise.all([
        User.countDocuments(),
        User.countDocuments({ role: 'organizer' }),
        User.countDocuments({ role: 'participant' }),
        Event.countDocuments(),
        Registration.countDocuments(),
      ])
      stats = {
        totalUsers: counts[0],
        organizers: counts[1],
        participants: counts[2],
        events: counts[3],
        registrations: counts[4],
      }
    } else if (role === 'organizer') {
      var myEventIds = await Event.find({ organizerId: req.user._id }).distinct('_id')
      var orgCounts = await Promise.all([
        Event.countDocuments({ organizerId: req.user._id }),
        Event.countDocuments({ organizerId: req.user._id, status: 'published' }),
        Registration.countDocuments({ eventId: { $in: myEventIds } }),
        Registration.countDocuments({ eventId: { $in: myEventIds }, status: 'confirmed' }),
        Registration.countDocuments({ eventId: { $in: myEventIds }, status: 'pending' }),
        Registration.countDocuments({ eventId: { $in: myEventIds }, status: 'waitlisted' }),
        Registration.countDocuments({ eventId: { $in: myEventIds }, status: 'cancelled' }),
      ])
      stats = {
        myEvents: orgCounts[0],
        published: orgCounts[1],
        totalRegistrations: orgCounts[2],
        confirmed: orgCounts[3],
        pending: orgCounts[4],
        waitlisted: orgCounts[5],
        cancelled: orgCounts[6],
      }
    } else {
      var partCounts = await Promise.all([
        Registration.countDocuments({
          userId: req.user._id,
          status: { $in: ['pending', 'confirmed', 'waitlisted'] },
        }),
        Registration.countDocuments({
          userId: req.user._id,
          status: 'cancelled',
        }),
      ])
      stats = {
        upcomingRegistrations: partCounts[0],
        pastRegistrations: partCounts[1],
      }
    }

    var featuredEvents = []
    var upcomingEvents = []
    var recentEvents = []
    var recentUsers = []
    var recentRegistrations = []

    if (role === 'participant') {
      featuredEvents = await Event.find({ status: 'published', date: { $gte: new Date() } })
        .sort({ date: 1 })
        .limit(3)
        .lean()
    }

    if (role === 'organizer') {
      upcomingEvents = await Event.find({
        organizerId: req.user._id,
        status: { $in: ['published', 'draft'] },
        date: { $gte: new Date() },
      })
        .sort({ date: 1 })
        .limit(5)
        .lean()
      var upIds = upcomingEvents.map(function (e) { return e._id })
      var upAgg = await Registration.aggregate([
        { $match: { eventId: { $in: upIds }, status: { $in: ['confirmed', 'pending'] } } },
        { $group: { _id: '$eventId', count: { $sum: 1 } } },
      ])
      var upMap = {}
      upAgg.forEach(function (r) { upMap[String(r._id)] = r.count })
      upcomingEvents.forEach(function (ev) {
        ev.activeRegs = upMap[String(ev._id)] || 0
        ev.remainingSeats = Math.max(0, (ev.capacity || 0) - ev.activeRegs)
      })
    }

    if (role === 'admin') {
      recentEvents = await Event.find({})
        .populate('organizerId', 'name email')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean()
      recentUsers = await User.find({})
        .select('-password')
        .sort({ createdAt: -1 })
        .limit(6)
        .lean()
      recentRegistrations = await Registration.find({})
        .populate('userId', 'name email')
        .populate('eventId', 'title')
        .sort({ registeredAt: -1 })
        .limit(8)
        .lean()
      var more = await Promise.all([
        User.countDocuments({ status: 'active' }),
        User.countDocuments({ status: 'suspended' }),
        Event.countDocuments({ status: 'published' }),
        Event.countDocuments({ status: 'draft' }),
        Registration.countDocuments({ status: 'confirmed' }),
        Registration.countDocuments({ status: 'pending' }),
        Registration.countDocuments({ status: 'waitlisted' }),
      ])
      stats.activeUsers = more[0]
      stats.suspendedUsers = more[1]
      stats.publishedEvents = more[2]
      stats.draftEvents = more[3]
      stats.confirmedRegs = more[4]
      stats.pendingRegs = more[5]
      stats.waitlistedRegs = more[6]
    }

    res.render('shared/dashboard', {
      stats: stats,
      featuredEvents: featuredEvents,
      upcomingEvents: upcomingEvents,
      recentEvents: recentEvents,
      recentUsers: recentUsers,
      recentRegistrations: recentRegistrations,
      formatDate: formatDate,
    })
  } catch (err) {
    console.log(err)
    res.render('shared/dashboard', {
      stats: {},
      featuredEvents: [],
      upcomingEvents: [],
      recentEvents: [],
      recentUsers: [],
      recentRegistrations: [],
      formatDate: formatDate,
      error: 'Failed to load dashboard',
    })
  }
})


router.get(
  '/registrations/:id/confirmation',
  requirePageAuth,
  async function (req, res) {
    try {
      var registration = await Registration.findById(req.params.id)
        .populate('eventId', 'title date location status image capacity organizerId')
        .lean()
      if (!registration) {
        return res.status(404).render('public/error', {
          message: 'Registration not found',
          error: { status: 404 },
        })
      }
      if (
        String(registration.userId) !== String(req.user._id) &&
        req.user.role !== 'admin'
      ) {
        return res.redirect('/my-registrations')
      }
      res.render('participant/confirmation', {
        registration: registration,
        event: registration.eventId,
        formatDate: formatDate,
      })
    } catch (err) {
      console.log(err)
      res.redirect('/my-registrations')
    }
  }
)

router.get('/profile', requirePageAuth, function (req, res) {
  res.render('shared/profile')
})

router.get('/my-registrations', requirePageAuth, async function (req, res) {
  try {
    var registrations = await Registration.find({ userId: req.user._id })
      .populate('eventId', 'title date location status capacity registrationDeadline image')
      .sort({ registeredAt: -1 })

    for (var i = 0; i < registrations.length; i++) {
      if (!registrations[i].checkInCode) {
        registrations[i].checkInCode = require('crypto').randomBytes(6).toString('hex').toUpperCase()
        await registrations[i].save()
      }
    }

    res.render('participant/registrations', {
      registrations: registrations.map(function (r) {
        return r.toObject ? r.toObject() : r
      }),
      formatDate: formatDate,
    })
  } catch (err) {
    console.log(err)
    res.render('participant/registrations', {
      registrations: [],
      formatDate: formatDate,
      error: 'Failed to load registrations',
    })
  }
})

router.get(
  '/organizer/events',
  requirePageAuth,
  requirePageRole('organizer'),
  async function (req, res) {
    try {
      var filter = { organizerId: req.user._id }
      var status = (req.query.status || '').trim()
      var keyword = (req.query.keyword || '').trim()
      if (status && ['draft', 'published', 'cancelled', 'completed'].indexOf(status) !== -1) {
        filter.status = status
      }
      if (keyword) {
        filter.$or = [
          { title: new RegExp(keyword, 'i') },
          { location: new RegExp(keyword, 'i') },
        ]
      }
      var events = await Event.find(filter).sort({ date: -1 }).lean()
      var ids = events.map(function (e) { return e._id })
      var regAgg = await Registration.aggregate([
        { $match: { eventId: { $in: ids } } },
        {
          $group: {
            _id: { eventId: '$eventId', status: '$status' },
            count: { $sum: 1 },
          },
        },
      ])
      var byEvent = {}
      regAgg.forEach(function (row) {
        var eid = String(row._id.eventId)
        if (!byEvent[eid]) {
          byEvent[eid] = { confirmed: 0, pending: 0, waitlisted: 0, cancelled: 0, active: 0 }
        }
        byEvent[eid][row._id.status] = row.count
        if (row._id.status === 'confirmed' || row._id.status === 'pending') {
          byEvent[eid].active += row.count
        }
      })
      events.forEach(function (ev) {
        var c = byEvent[String(ev._id)] || { confirmed: 0, pending: 0, waitlisted: 0, cancelled: 0, active: 0 }
        ev.regStats = c
        ev.remainingSeats = Math.max(0, (ev.capacity || 0) - (c.active || 0))
      })

      var statusCounts = {
        all: await Event.countDocuments({ organizerId: req.user._id }),
        draft: await Event.countDocuments({ organizerId: req.user._id, status: 'draft' }),
        published: await Event.countDocuments({ organizerId: req.user._id, status: 'published' }),
        cancelled: await Event.countDocuments({ organizerId: req.user._id, status: 'cancelled' }),
        completed: await Event.countDocuments({ organizerId: req.user._id, status: 'completed' }),
      }

      res.render('organizer/events', {
        events: events,
        formatDate: formatDate,
        filters: { status: status, keyword: keyword },
        statusCounts: statusCounts,
      })
    } catch (err) {
      console.log(err)
      res.render('organizer/events', {
        events: [],
        formatDate: formatDate,
        filters: { status: '', keyword: '' },
        statusCounts: { all: 0, draft: 0, published: 0, cancelled: 0, completed: 0 },
        error: 'Failed to load events',
      })
    }
  }
)

router.get(
  '/organizer/events/new',
  requirePageAuth,
  requirePageRole('organizer'),
  function (req, res) {
    res.render('organizer/event-form', {
      mode: 'create',
      event: null,
      toLocalInput: toLocalInput,
    })
  }
)

router.get(
  '/organizer/events/:id/edit',
  requirePageAuth,
  requirePageRole('organizer', 'admin'),
  async function (req, res) {
    try {
      var event = await Event.findById(req.params.id).lean()
      if (!event) {
        return res.status(404).render('public/error', {
          message: 'Event not found',
          error: { status: 404 },
        })
      }
      var isOwner = String(event.organizerId) === String(req.user._id)
      var isCoHost = Array.isArray(event.coHostIds) && event.coHostIds.some(function (id) {
        return String(id) === String(req.user._id)
      })
      if (!isOwner && !isCoHost && req.user.role !== 'admin') {
        return res.redirect('/organizer/events')
      }
      res.render('organizer/event-form', {
        mode: 'edit',
        event: event,
        toLocalInput: toLocalInput,
      })
    } catch (err) {
      console.log(err)
      res.redirect('/organizer/events')
    }
  }
)


router.get(
  '/organizer/events/:id/overview',
  requirePageAuth,
  requirePageRole('organizer', 'admin'),
  async function (req, res) {
    try {
      var event = await Event.findById(req.params.id).lean()
      if (!event) {
        return res.status(404).render('public/error', {
          message: 'Event not found',
          error: { status: 404 },
        })
      }
      var isOwner = String(event.organizerId) === String(req.user._id)
      var isCoHost = Array.isArray(event.coHostIds) && event.coHostIds.some(function (id) {
        return String(id) === String(req.user._id)
      })
      if (!isOwner && !isCoHost && req.user.role !== 'admin') {
        return res.redirect('/organizer/events')
      }

      var registrations = await Registration.find({ eventId: event._id })
        .populate('userId', 'name email avatar')
        .sort({ registeredAt: 1 })
        .lean()

      var confirmed = 0
      var pending = 0
      var waitlisted = 0
      var cancelled = 0
      var checkedIn = 0
      registrations.forEach(function (r) {
        if (r.status === 'confirmed') confirmed++
        else if (r.status === 'pending') pending++
        else if (r.status === 'waitlisted') waitlisted++
        else if (r.status === 'cancelled') cancelled++
        if (r.checkedIn) checkedIn++
      })
      var registeredCount = confirmed + pending
      var remainingSeats = Math.max(0, event.capacity - registeredCount)
      var checkInRate =
        registeredCount > 0 ? Math.round((checkedIn / registeredCount) * 100) : 0

      res.render('organizer/overview', {
        event: event,
        registrations: registrations,
        stats: {
          confirmed: confirmed,
          pending: pending,
          waitlisted: waitlisted,
          cancelled: cancelled,
          checkedIn: checkedIn,
          registeredCount: registeredCount,
          remainingSeats: remainingSeats,
          capacity: event.capacity,
          checkInRate: checkInRate,
        },
        formatDate: formatDate,
        backHref:
          req.user.role === 'admin' ? '/admin/events' : '/organizer/events',
      })
    } catch (err) {
      console.log(err)
      res.redirect('/organizer/events')
    }
  }
)

router.get(
  '/organizer/events/:id/participants',
  requirePageAuth,
  requirePageRole('organizer', 'admin'),
  async function (req, res) {
    try {
      var event = await Event.findById(req.params.id).lean()
      if (!event) {
        return res.status(404).render('public/error', {
          message: 'Event not found',
          error: { status: 404 },
        })
      }
      var isOwner = String(event.organizerId) === String(req.user._id)
      var isCoHost = Array.isArray(event.coHostIds) && event.coHostIds.some(function (id) {
        return String(id) === String(req.user._id)
      })
      if (!isOwner && !isCoHost && req.user.role !== 'admin') {
        return res.redirect('/organizer/events')
      }

      var registrations = await Registration.find({ eventId: event._id })
        .populate('userId', 'name email avatar')
        .sort({ registeredAt: -1 })
        .lean()

      var confirmed = 0
      var pending = 0
      var waitlisted = 0
      var cancelled = 0
      var checkedIn = 0
      var collected = 0
      var outstanding = 0
      var activeRegs = 0
      registrations.forEach(function (r) {
        if (r.status === 'confirmed') confirmed++
        else if (r.status === 'pending') pending++
        else if (r.status === 'waitlisted') waitlisted++
        else if (r.status === 'cancelled') cancelled++
        if (r.checkedIn) checkedIn++
        if (r.status !== 'cancelled') {
          activeRegs++
          var amt = Number(r.amountDue) || 0
          if (r.paymentStatus === 'paid') collected += amt
          else if (r.paymentStatus === 'pending') outstanding += amt
        }
      })
      var registeredCount = confirmed + pending
      var remainingSeats = Math.max(0, event.capacity - registeredCount)
      var price = Number(event.ticketPrice) || 0
      var currency = event.currency || 'USD'
      var maxFees = price * (Number(event.capacity) || 0)
      var potentialFromActive = collected + outstanding

      res.render('organizer/participants', {
        event: event,
        registrations: registrations,
        stats: {
          registeredCount: registeredCount,
          remainingSeats: remainingSeats,
          waitlistSize: waitlisted,
          confirmed: confirmed,
          pending: pending,
          cancelled: cancelled,
          checkedIn: checkedIn,
        },
        feeStats: {
          currency: currency,
          ticketPrice: price,
          maxFees: maxFees,
          collected: collected,
          outstanding: outstanding,
          potentialFromActive: potentialFromActive,
          activeRegs: activeRegs,
        },
        formatDate: formatDate,
        backHref:
          req.user.role === 'admin' ? '/admin/events' : '/organizer/events',
      })
    } catch (err) {
      console.log(err)
      res.redirect('/organizer/events')
    }
  }
)


router.get(
  '/organizer/events/:id/participants/export',
  requirePageAuth,
  requirePageRole('organizer', 'admin'),
  async function (req, res) {
    try {
      var event = await Event.findById(req.params.id).lean()
      if (!event) {
        return res.status(404).send('Event not found')
      }
      var isOwner = String(event.organizerId) === String(req.user._id)
      if (!isOwner && req.user.role !== 'admin') {
        return res.status(403).send('Not your event')
      }

      var registrations = await Registration.find({ eventId: event._id })
        .populate('userId', 'name email phone')
        .sort({ registeredAt: -1 })
        .lean()

      function csvEscape(value) {
        var s = value == null ? '' : String(value)
        if (/[",\n\r]/.test(s)) {
          return '"' + s.replace(/"/g, '""') + '"'
        }
        return s
      }

      var lines = ['Name,Email,Phone,Status,Checked In,Check-In Code,Notes,Registered At']
      registrations.forEach(function (r) {
        var u = r.userId || {}
        lines.push(
          [
            csvEscape(u.name),
            csvEscape(u.email),
            csvEscape(u.phone),
            csvEscape(r.status),
            csvEscape(r.checkedIn ? 'yes' : 'no'),
            csvEscape(r.checkInCode || ''),
            csvEscape(r.notes || ''),
            csvEscape(r.registeredAt ? new Date(r.registeredAt).toISOString() : ''),
          ].join(',')
        )
      })

      var safeTitle = String(event.title || 'event')
        .replace(/[^a-z0-9-_]+/gi, '_')
        .slice(0, 40)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="' + safeTitle + '_participants.csv"'
      )
      res.send(lines.join('\n'))
    } catch (err) {
      console.log(err)
      res.status(500).send('Failed to export participants')
    }
  }
)


router.get(
  '/organizer/events/:id/check-in',
  requirePageAuth,
  requirePageRole('organizer', 'admin'),
  async function (req, res) {
    try {
      var event = await Event.findById(req.params.id).lean()
      if (!event) {
        return res.status(404).render('public/error', {
          message: 'Event not found',
          error: { status: 404 },
        })
      }
      var isOwner = String(event.organizerId) === String(req.user._id)
      var isCoHost = Array.isArray(event.coHostIds) && event.coHostIds.some(function (id) {
        return String(id) === String(req.user._id)
      })
      if (!isOwner && !isCoHost && req.user.role !== 'admin') {
        return res.redirect('/organizer/events')
      }

      var registrations = await Registration.find({
        eventId: event._id,
        status: { $ne: 'cancelled' },
      })
        .populate('userId', 'name email avatar')
        .sort({ registeredAt: -1 })
        .lean()

      var checkedIn = 0
      registrations.forEach(function (r) {
        if (r.checkedIn) checkedIn++
      })

      res.render('organizer/check-in', {
        event: event,
        registrations: registrations,
        stats: {
          total: registrations.length,
          checkedIn: checkedIn,
          remaining: Math.max(0, registrations.length - checkedIn),
        },
        formatDate: formatDate,
        backHref:
          req.user.role === 'admin' ? '/admin/events' : '/organizer/events',
      })
    } catch (err) {
      console.log(err)
      res.redirect('/organizer/events')
    }
  }
)


router.get(
  '/admin/registrations',
  requirePageAuth,
  requirePageRole('admin'),
  async function (req, res) {
    try {
      var filter = {}
      var status = (req.query.status || '').trim()
      var keyword = (req.query.keyword || '').trim()
      if (status && ['pending', 'confirmed', 'waitlisted', 'cancelled'].indexOf(status) !== -1) {
        filter.status = status
      }
      var registrations = await Registration.find(filter)
        .populate('userId', 'name email avatar role')
        .populate('eventId', 'title date location status')
        .sort({ registeredAt: -1 })
        .limit(200)
        .lean()
      if (keyword) {
        var q = keyword.toLowerCase()
        registrations = registrations.filter(function (r) {
          var name = (r.userId && r.userId.name) || ''
          var email = (r.userId && r.userId.email) || ''
          var title = (r.eventId && r.eventId.title) || ''
          return (
            name.toLowerCase().indexOf(q) !== -1 ||
            email.toLowerCase().indexOf(q) !== -1 ||
            title.toLowerCase().indexOf(q) !== -1
          )
        })
      }
      var counts = {
        all: await Registration.countDocuments(),
        confirmed: await Registration.countDocuments({ status: 'confirmed' }),
        pending: await Registration.countDocuments({ status: 'pending' }),
        waitlisted: await Registration.countDocuments({ status: 'waitlisted' }),
        cancelled: await Registration.countDocuments({ status: 'cancelled' }),
      }
      res.render('admin/registrations', {
        registrations: registrations,
        filters: { status: status, keyword: keyword },
        counts: counts,
        formatDate: formatDate,
      })
    } catch (err) {
      console.log(err)
      res.render('admin/registrations', {
        registrations: [],
        filters: { status: '', keyword: '' },
        counts: { all: 0, confirmed: 0, pending: 0, waitlisted: 0, cancelled: 0 },
        formatDate: formatDate,
        error: 'Failed to load registrations',
      })
    }
  }
)

router.get('/admin', requirePageAuth, requirePageRole('admin'), async function (req, res) {
  try {
    var results = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ role: 'organizer' }),
      User.countDocuments({ role: 'participant' }),
      User.countDocuments({ status: 'active' }),
      User.countDocuments({ status: 'suspended' }),
      Event.countDocuments(),
      Event.countDocuments({ status: 'draft' }),
      Event.countDocuments({ status: 'published' }),
      Event.countDocuments({ status: 'cancelled' }),
      Event.countDocuments({ status: 'completed' }),
      Registration.countDocuments(),
      Registration.countDocuments({ status: 'confirmed' }),
      Registration.countDocuments({ status: 'pending' }),
      Registration.countDocuments({ status: 'waitlisted' }),
    ])
    var stats = {
      totalUsers: results[0],
      admins: results[1],
      organizers: results[2],
      participants: results[3],
      activeUsers: results[4],
      suspendedUsers: results[5],
      events: results[6],
      draftEvents: results[7],
      publishedEvents: results[8],
      cancelledEvents: results[9],
      completedEvents: results[10],
      registrations: results[11],
      confirmedRegs: results[12],
      pendingRegs: results[13],
      waitlistedRegs: results[14],
    }
    var recentEvents = await Event.find({})
      .populate('organizerId', 'name email')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean()
    var recentUsers = await User.find({})
      .select('-password')
      .sort({ createdAt: -1 })
      .limit(8)
      .lean()
    var recentRegistrations = await Registration.find({})
      .populate('userId', 'name email')
      .populate('eventId', 'title')
      .sort({ registeredAt: -1 })
      .limit(10)
      .lean()
    var trend = []
    for (var i = 13; i >= 0; i--) {
      var dayStart = new Date()
      dayStart.setHours(0, 0, 0, 0)
      dayStart.setDate(dayStart.getDate() - i)
      var dayEnd = new Date(dayStart)
      dayEnd.setDate(dayEnd.getDate() + 1)
      trend.push({ date: dayStart, start: dayStart, end: dayEnd, count: 0 })
    }
    if (trend.length) {
      var trendRegs = await Registration.find({
        registeredAt: { $gte: trend[0].start, $lt: trend[trend.length - 1].end },
      })
        .select('registeredAt')
        .lean()
      trendRegs.forEach(function (r) {
        var t = new Date(r.registeredAt).getTime()
        for (var j = 0; j < trend.length; j++) {
          if (t >= trend[j].start.getTime() && t < trend[j].end.getTime()) {
            trend[j].count++
            break
          }
        }
      })
    }
    var regTrend = trend.map(function (d) {
      return {
        label: d.date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        count: d.count,
      }
    })

    res.render('admin/dashboard', {
      stats: stats,
      recentEvents: recentEvents,
      recentUsers: recentUsers,
      recentRegistrations: recentRegistrations,
      regTrend: regTrend,
      formatDate: formatDate,
    })
  } catch (err) {
    console.log(err)
    res.render('admin/dashboard', {
      stats: {},
      recentEvents: [],
      recentUsers: [],
      recentRegistrations: [],
      regTrend: [],
      formatDate: formatDate,
      error: 'Failed to load stats',
    })
  }
})

router.get(
  '/admin/users',
  requirePageAuth,
  requirePageRole('admin'),
  async function (req, res) {
    try {
      var filter = {}
      var keyword = (req.query.keyword || '').trim()
      var role = req.query.role || ''
      var status = req.query.status || ''
      if (role) filter.role = role
      if (status) filter.status = status
      if (keyword) {
        filter.$or = [
          { name: { $regex: keyword, $options: 'i' } },
          { email: { $regex: keyword, $options: 'i' } },
        ]
      }
      var users = await User.find(filter).select('-password').sort({ createdAt: -1 }).lean()
      res.render('admin/users', {
        users: users,
        filters: { keyword: keyword, role: role, status: status },
      })
    } catch (err) {
      console.log(err)
      res.render('admin/users', {
        users: [],
        filters: { keyword: '', role: '', status: '' },
        error: 'Failed to load users',
      })
    }
  }
)

router.get(
  '/admin/events',
  requirePageAuth,
  requirePageRole('admin'),
  async function (req, res) {
    try {
      var filter = {}
      var keyword = (req.query.keyword || '').trim()
      var status = req.query.status || ''
      if (status) filter.status = status
      if (keyword) {
        filter.$or = [
          { title: { $regex: keyword, $options: 'i' } },
          { location: { $regex: keyword, $options: 'i' } },
        ]
      }
      var events = await Event.find(filter)
        .populate('organizerId', 'name email avatar')
        .sort({ date: -1 })
        .lean()
      var counts = {
        all: await Event.countDocuments(),
        draft: await Event.countDocuments({ status: 'draft' }),
        published: await Event.countDocuments({ status: 'published' }),
        cancelled: await Event.countDocuments({ status: 'cancelled' }),
        completed: await Event.countDocuments({ status: 'completed' }),
      }
      res.render('admin/events', {
        events: events,
        counts: counts,
        filters: { keyword: keyword, status: status },
        formatDate: formatDate,
      })
    } catch (err) {
      console.log(err)
      res.render('admin/events', {
        events: [],
        counts: {},
        filters: { keyword: '', status: '' },
        formatDate: formatDate,
        error: 'Failed to load events',
      })
    }
  }
)

router.get(
  '/admin/events/:id/participants',
  requirePageAuth,
  requirePageRole('admin'),
  async function (req, res) {
    try {
      var event = await Event.findById(req.params.id).lean()
      if (!event) {
        return res.status(404).render('public/error', {
          message: 'Event not found',
          error: { status: 404 },
        })
      }
      var registrations = await Registration.find({ eventId: event._id })
        .populate('userId', 'name email avatar')
        .sort({ registeredAt: -1 })
        .lean()

      var confirmed = 0
      var pending = 0
      var waitlisted = 0
      var cancelled = 0
      var checkedIn = 0
      var collected = 0
      var outstanding = 0
      var activeRegs = 0
      registrations.forEach(function (r) {
        if (r.status === 'confirmed') confirmed++
        else if (r.status === 'pending') pending++
        else if (r.status === 'waitlisted') waitlisted++
        else if (r.status === 'cancelled') cancelled++
        if (r.checkedIn) checkedIn++
        if (r.status !== 'cancelled') {
          activeRegs++
          var amt = Number(r.amountDue) || 0
          if (r.paymentStatus === 'paid') collected += amt
          else if (r.paymentStatus === 'pending') outstanding += amt
        }
      })
      var registeredCount = confirmed + pending
      var remainingSeats = Math.max(0, event.capacity - registeredCount)
      var price = Number(event.ticketPrice) || 0
      var currency = event.currency || 'USD'
      var maxFees = price * (Number(event.capacity) || 0)
      var potentialFromActive = collected + outstanding

      res.render('organizer/participants', {
        event: event,
        registrations: registrations,
        stats: {
          registeredCount: registeredCount,
          remainingSeats: remainingSeats,
          waitlistSize: waitlisted,
          confirmed: confirmed,
          pending: pending,
          cancelled: cancelled,
          checkedIn: checkedIn,
        },
        feeStats: {
          currency: currency,
          ticketPrice: price,
          maxFees: maxFees,
          collected: collected,
          outstanding: outstanding,
          potentialFromActive: potentialFromActive,
          activeRegs: activeRegs,
        },
        formatDate: formatDate,
        backHref: '/admin/events',
      })
    } catch (err) {
      console.log(err)
      res.redirect('/admin/events')
    }
  }
)



router.get('/notifications', requirePageAuth, function (req, res) {
  res.render('shared/notifications')
})

router.get('/favorites', requirePageAuth, async function (req, res) {
  try {
    var favorites = await Favorite.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('eventId')
      .lean()
    res.render('participant/favorites', {
      favorites: favorites.filter(function (f) { return f.eventId }),
      formatDate: formatDate,
    })
  } catch (err) {
    res.render('participant/favorites', { favorites: [], formatDate: formatDate })
  }
})

router.get('/admin/audit', requirePageAuth, requirePageRole('admin'), async function (req, res) {
  try {
    var logs = await AuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('actorId', 'name email role')
      .lean()
    res.render('admin/audit', { logs: logs, formatDate: formatDate })
  } catch (err) {
    res.render('admin/audit', { logs: [], formatDate: formatDate, error: 'Failed to load audit log' })
  }
})


module.exports = router
