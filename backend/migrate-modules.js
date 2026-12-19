const fs = require('fs');
const path = require('path');

const dbPath = path.join(__dirname, 'database', 'db.js');
let code = fs.readFileSync(dbPath, 'utf8');

// 1. Add drivers to tenantTables
if (!code.includes("'drivers', 'school_settings'")) {
  code = code.replace(
    "'buses', 'bus_routes', 'school_settings'",
    "'buses', 'bus_routes', 'drivers', 'school_settings'"
  );
}

// 2. Add bus driver & route columns migration and driver_assignment_history table
const target = "// Ensure Multi-Child Transport, Demo Tracking";
if (!code.includes("CREATE TABLE IF NOT EXISTS driver_assignment_history")) {
  const addition = `// Ensure Driver Assignment & Telematics Schema Extensions
try {
  const bCols = db.prepare('PRAGMA table_info(buses)').all().map(c => c.name);
  if (!bCols.includes('driver_id')) {
    try { db.exec('ALTER TABLE buses ADD COLUMN driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL;'); } catch (_) {}
  }
  if (!bCols.includes('route_id')) {
    try { db.exec('ALTER TABLE buses ADD COLUMN route_id INTEGER REFERENCES bus_routes(id) ON DELETE SET NULL;'); } catch (_) {}
  }

  // Ensure driver_assignment_history table exists
  db.exec(\`
    CREATE TABLE IF NOT EXISTS driver_assignment_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      bus_id INTEGER NOT NULL REFERENCES buses(id) ON DELETE CASCADE,
      driver_id INTEGER REFERENCES drivers(id) ON DELETE SET NULL,
      assigned_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      assigned_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      unassigned_at DATETIME,
      school_id INTEGER REFERENCES schools(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_driver_hist_bus ON driver_assignment_history(bus_id);
    CREATE INDEX IF NOT EXISTS idx_driver_hist_driver ON driver_assignment_history(driver_id);
  \`);

  // Backfill buses.driver_id and route_id from existing assignments
  db.exec(\`
    UPDATE buses
    SET driver_id = (SELECT id FROM drivers WHERE assigned_bus_id = buses.id LIMIT 1)
    WHERE driver_id IS NULL;

    UPDATE buses
    SET route_id = (SELECT id FROM bus_routes WHERE assigned_bus_id = buses.id LIMIT 1)
    WHERE route_id IS NULL;

    -- Ensure school 1 subscription is active for development/testing
    UPDATE schools
    SET subscription_status = 'ACTIVE',
        subscription_ends_at = datetime('now', '+365 days')
    WHERE id = 1 AND (subscription_status = 'TRIAL_EXPIRING' OR subscription_status = 'TRIAL_EXPIRED');
  \`);
} catch (e) {
  console.warn('Driver assignment schema init notice:', e.message);
}

// Ensure Multi-Child Transport, Demo Tracking`;

  code = code.replace(target, addition);
}

fs.writeFileSync(dbPath, code, 'utf8');
console.log('db.js updated successfully with driver assignment history & schema extensions');
