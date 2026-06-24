
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { generateHMAC, verifyHMAC } = require('../utils/crypto');
const { insertEvent, getEventsByTraceId, getAllEvents } = require('./database');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PRAVAH_PORT || 3003;
const PRAVAH_HMAC_SECRET = process.env.PRAVAH_HMAC_SECRET;
const path = require('path');

app.use(express.static(path.join(__dirname, '../public')));

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'pravah' });
});

app.get('/events/recent', (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const events = getAllEvents.all().slice(-limit);
    res.json({
      events: events.map(event => ({
        ...event,
        data: JSON.parse(event.data)
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch recent events' });
  }
});

app.post('/log', (req, res) => {
  try {
    const event = req.body;
    const { event_id, trace_id, execution_id, schema_version, timestamp, service, event_type, data, service_signature } = event;

    if (!event_id || !trace_id || !execution_id || !schema_version || !timestamp || !service || !event_type || !data || !service_signature) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const eventData = { event_id, trace_id, execution_id, schema_version, timestamp, service, event_type, data };
    const serviceSecret = process.env[`${service.toUpperCase()}_HMAC_SECRET`];
    if (!serviceSecret || !verifyHMAC(eventData, service_signature, serviceSecret)) {
      return res.status(403).json({ error: 'Invalid service signature' });
    }

    insertEvent.run(
      event_id,
      trace_id,
      execution_id,
      schema_version,
      timestamp,
      service,
      event_type,
      data,
      service_signature
    );

    res.status(201).json({ status: 'logged', event_id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to log event' });
  }
});

app.get('/replay/:trace_id', (req, res) => {
  try {
    const trace_id = req.params.trace_id;
    const events = getEventsByTraceId.all(trace_id);
    
    const reconstructedTrace = {
      trace_id,
      events: events.map(event => ({
        ...event,
        data: JSON.parse(event.data)
      }))
    };

    res.json(reconstructedTrace);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to reconstruct trace' });
  }
});

app.get('/events', (req, res) => {
  try {
    const events = getAllEvents.all();
    res.json({
      events: events.map(event => ({
        ...event,
        data: JSON.parse(event.data)
      }))
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

app.listen(PORT, () => {
  console.log(`Pravah service running on http://localhost:${PORT}`);
});
