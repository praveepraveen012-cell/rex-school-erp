const fs = require('fs');
const express = require('express');
const cors = require('cors');
const path = require('path');
const config = require('./config/env');
const errorHandler = require('./middleware/errorHandler');

// Route modules
const authRoutes = require('./routes/auth.routes');
const studentsRoutes = require('./routes/students.routes');
const teachersRoutes = require('./routes/teachers.routes');
const parentsRoutes = require('./routes/parents.routes');
const classesRoutes = require('./routes/classes.routes');
const attendanceRoutes = require('./routes/attendance.routes');
const eventsRoutes = require('./routes/events.routes');
const liveEventsRoutes = require('./routes/liveEvents.routes');
const notificationsRoutes = require('./routes/notifications.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const settingsRoutes = require('./routes/settings.routes');
const auditRoutes = require('./routes/audit.routes');
const smsRoutes = require('./routes/sms.routes');
const homeworkRoutes = require('./routes/homework.routes');
const feesRoutes = require('./routes/fees.routes');
const transportRoutes = require('./routes/transport.routes');
const adminRoutes = require('./routes/admin.routes');
const admissionsRoutes = require('./routes/admissions.routes');
const academicRoutes = require('./routes/academic.routes');
const campusRoutes = require('./routes/campus.routes');
const hrRoutes = require('./routes/hr.routes');
const intelligenceRoutes = require('./routes/intelligence.routes');
const aiRoutes = require('./routes/ai.routes');
const platformRoutes = require('./routes/platform.routes');
const schoolRoutes = require('./routes/school.routes');
const subscriptionsRoutes = require('./routes/subscriptions.routes');
const enforceActiveSubscription = require('./middleware/subscriptionCheck');
const reminderScheduler = require('./services/reminderScheduler');

// Start background automated reminder scheduler
try {
  reminderScheduler.start();
} catch (schedErr) {
  console.warn('Reminder scheduler startup notice:', schedErr.message);
}

const app = express();

// Security & Parsing Middleware
const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'https://grexio.grexotix.com,https://www.grexio.grexotix.com')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || config.isDev || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('CORS policy: Origin not allowed.'));
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Custom Secure Headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  next();
});

// Health Check API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Grexio School Management API',
    brand: 'Product of Grexio',
    tagline: 'Empowering Schools with Smart Management',
    version: '2.5.0-multitenant',
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv
  });
});

// Clean browser GET routes for public SPA entry points
app.get(['/login', '/register', '/platform-admin', '/school-admin'], (req, res, next) => {
  const rootDir = path.resolve(__dirname, '..');
  if (fs.existsSync(path.join(rootDir, 'index.html'))) {
    return res.sendFile('index.html', { root: rootDir });
  }
  next();
});

// Mount REST API Routes
app.use('/api/auth', authRoutes);
app.use('/api/login', authRoutes);
app.use('/login', authRoutes);
app.use('/api/platform', platformRoutes);
app.use('/api/subscriptions', subscriptionsRoutes);

// Protect operational mutating routes with 7-day trial & subscription check
app.use('/api', enforceActiveSubscription);

app.use('/api/students', studentsRoutes);
app.use('/api/teachers', teachersRoutes);
app.use('/api/parents', parentsRoutes);
app.use('/api/classes', classesRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api/live-events', liveEventsRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/sms', smsRoutes);
app.use('/api/homework', homeworkRoutes);
app.use('/api/fees', feesRoutes);
app.use('/api/transport', transportRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/admissions', admissionsRoutes);
app.use('/api/academic', academicRoutes);
app.use('/api/campus', campusRoutes);
app.use('/api/hr', hrRoutes);
app.use('/api/intelligence', intelligenceRoutes);
if (typeof aiRoutes !== 'undefined') app.use('/api/ai', aiRoutes);
app.use('/api/school', schoolRoutes);

// Global Error Handler for API
app.use('/api', errorHandler);

// Direct Android APK Download Routes
app.get(['/download/apk', '/download/app', '/app-release.apk', '/GrexotixSchoolManagement.apk', '/GrexotixSchoolManagement-v2.5.apk'], (req, res) => {
  const apkFile = path.resolve(__dirname, '..', 'GrexotixSchoolManagement-v2.5.apk');
  if (fs.existsSync(apkFile)) {
    const stat = fs.statSync(apkFile);
    res.writeHead(200, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="GrexotixSchoolManagement-v2.5.apk"',
      'Content-Length': stat.size
    });
    return fs.createReadStream(apkFile).pipe(res);
  }
  return res.status(404).json({ success: false, error: 'APK package not found.' });
});

// Security Middleware: Block direct static downloads of sensitive files
app.use((req, res, next) => {
  const urlPath = req.path.toLowerCase();
  const sensitiveExtensions = ['.sqlite', '.sqlite-wal', '.sqlite-shm', '.env', '.sql', '.log', '.ps1', '.yml', '.yaml', '.key', '.jks', '.lock'];
  const sensitiveFiles = ['package.json', 'package-lock.json', 'pubspec.yaml', 'database.sqlite'];
  
  if (
    sensitiveExtensions.some(ext => urlPath.endsWith(ext) || urlPath.includes(`${ext}.`) || urlPath.includes(`${ext}/`)) ||
    sensitiveFiles.some(file => urlPath.includes(file)) ||
    urlPath.includes('/.git') ||
    urlPath.includes('/backend') ||
    urlPath.includes('/lib') ||
    urlPath.includes('/android') ||
    urlPath.includes('/ios')
  ) {
    return res.status(403).json({ success: false, error: 'Forbidden: Direct access to system files is strictly prohibited.' });
  }
  next();
});

// Serve Frontend Static Assets
const PUBLIC_DIR = path.resolve(__dirname, '..');
app.use(express.static(PUBLIC_DIR, { index: 'index.html', dotfiles: 'ignore' }));

// SPA Fallback for client routes
app.use((req, res) => {
  if (req.url.startsWith('/api') || req.method !== 'GET') {
    return res.status(404).json({ success: false, error: 'Endpoint not found.' });
  }
  const indexFile = path.join(PUBLIC_DIR, 'index.html');
  if (fs.existsSync(indexFile)) {
    return res.sendFile(indexFile);
  }
  return res.status(404).send('Not Found');
});

module.exports = app;
