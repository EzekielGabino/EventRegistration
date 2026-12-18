require("dotenv").config();

var createError = require("http-errors");
var express = require("express");
var path = require("path");
var cookieParser = require("cookie-parser");
var logger = require("morgan");

var indexRouter = require("./routes/index");
var usersRouter = require("./routes/users");
var authRouter = require("./routes/auth");
var dashboardRouter = require("./routes/dashboard");
var eventsRouter = require("./routes/events");
var registrationsRouter = require("./routes/registrations");
var adminRouter = require("./routes/admin");
var notificationsRouter = require("./routes/notifications");
var favoritesRouter = require("./routes/favorites");

const connectdb = require("./db/connectdb");
const seedIfNeeded = require("./db/seed");

connectdb().then(function () {
  return seedIfNeeded();
}).catch(function (err) {
  console.log(err);
});

var app = express();

app.set("views", path.join(__dirname, "views"));
app.set("view engine", "ejs");

app.use(logger("dev"));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

app.use("/", indexRouter);
app.use("/users", usersRouter);
app.use("/api/auth", authRouter);
app.use("/api/dashboard", dashboardRouter);
app.use("/api/events", eventsRouter);
app.use("/api/registrations", registrationsRouter);
app.use("/api/admin", adminRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api/favorites", favoritesRouter);

app.use(function (req, res, next) {
  next(createError(404));
});

app.use(function (err, req, res, next) {
  res.locals.message = err.message;
  res.locals.error = req.app.get("env") === "development" ? err : {};
  res.status(err.status || 500);
  res.render("public/error");
});

app.listen(3000, function () {
  console.log("Server listening on port 3000");
});

module.exports = app;
