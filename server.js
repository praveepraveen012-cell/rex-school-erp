const app = require('./backend/app');
const config = require('./backend/config/env');
const db = require('./backend/database/db');
const seedDatabase = require('./backend/database/seed');

// Verify initial database seed
try {
  const userCount = db.get(`SELECT COUNT(*) as count FROM users`);
  if (!userCount || userCount.count === 0) {
    console.log('Database empty. Running initial seed...');
    seedDatabase();
  }
} catch (e) {
  console.log('Running setup seed...');
  seedDatabase();
}

const homeworkService = require('./backend/services/homeworkService');
const webrtcSignallingService = require('./backend/services/webrtcSignallingService');

const server = app.listen(config.port, () => {
  console.log('================================================================');
  console.log(`🚀 Grexio School Management`);
  console.log(`🌐 Server running at: http://localhost:${config.port}`);
  console.log(`📡 API Base URL:       http://localhost:${config.port}/api`);
  console.log(`🛡️  Role Access:        Platform Admin, School Super Admin, Teacher (OTP), Parent`);
  console.log(`💾 Database:           SQLite (Relational, Foreign Keys ON)`);
  console.log(`⏰ Timezone:           ${config.schoolTimezone} (5 PM Auto-Send active)`);
  console.log('================================================================');

  // Start background auto-send scheduler
  homeworkService.startScheduler();
});

// Attach WebRTC Signalling WebSocket Server (/ws/live-stream)
webrtcSignallingService.attachWebSocketServer(server);

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  homeworkService.stopScheduler();
  server.close(() => {
    console.log('HTTP server closed');
  });
});

module.exports = server;
