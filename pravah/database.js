
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'pravah.db'));

db.exec(`
  CREATE TABLE IF NOT EXISTS events (
    ordering_index INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id TEXT NOT NULL,
    trace_id TEXT NOT NULL,
    execution_id TEXT NOT NULL,
    schema_version TEXT NOT NULL,
    timestamp INTEGER NOT NULL,
    service TEXT NOT NULL,
    event_type TEXT NOT NULL,
    data TEXT NOT NULL,
    service_signature TEXT NOT NULL
  );
`);

const insertEvent = db.prepare(`
  INSERT INTO events (event_id, trace_id, execution_id, schema_version, timestamp, service, event_type, data, service_signature)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const getEventsByTraceId = db.prepare(`
  SELECT * FROM events WHERE trace_id = ? ORDER BY ordering_index ASC
`);

const getAllEvents = db.prepare(`
  SELECT * FROM events ORDER BY ordering_index ASC
`);

module.exports = {
  db,
  insertEvent,
  getEventsByTraceId,
  getAllEvents
};
