var express = require('express')
var router = express.Router()

router.get('/', function (req, res) {
  res.render('index')
})

router.get('/login', function (req, res) {
  res.render('login')
})

router.get('/register', function (req, res) {
  res.render('register')
})

router.get('/dashboard', function (req, res) {
  res.render('dashboard')
})

router.get('/profile', function (req, res) {
  res.render('profile')
})

router.get('/events', function (req, res) {
  res.render('events-list')
})

router.get('/events/:id', function (req, res) {
  res.render('event-detail', { eventId: req.params.id })
})

router.get('/my-registrations', function (req, res) {
  res.render('my-registrations')
})

router.get('/organizer/events', function (req, res) {
  res.render('organizer-events')
})

router.get('/organizer/events/new', function (req, res) {
  res.render('event-form', { mode: 'create', eventId: null })
})

router.get('/organizer/events/:id/edit', function (req, res) {
  res.render('event-form', { mode: 'edit', eventId: req.params.id })
})

router.get('/organizer/events/:id/participants', function (req, res) {
  res.render('event-participants', { eventId: req.params.id })
})

router.get('/admin', function (req, res) {
  res.render('admin-dashboard')
})

router.get('/admin/users', function (req, res) {
  res.render('admin-users')
})

router.get('/admin/events', function (req, res) {
  res.render('admin-events')
})

router.get('/admin/events/:id/participants', function (req, res) {
  res.render('event-participants', { eventId: req.params.id })
})

module.exports = router
