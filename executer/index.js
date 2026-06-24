
require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const { generateHMAC, verifyHMAC } = require('../utils/crypto');
const REJECTION_TAXONOMY = require('../utils/rejection-taxonomy');
const ReplayCache = require('../utils/replay-cache');
const fetch = require('node-fetch');

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.EXECUTER_PORT || 3002;
const EXECUTER_HMAC_SECRET = process.env.EXECUTER_HMAC_SECRET;
const PRAVAH_URL = process.env.PRAVAH_URL || `http://localhost:${process.env.PRAVAH_PORT || 3003}`;
const replayCache = new ReplayCache();

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'executer' });
});

app.post('/execute', async (req, res) => {
  try {
    const { action, data, trace_id, execution_id, timestamp, nonce, caller, service_signature } = req.body;

    if (!action || !trace_id || !execution_id || !timestamp || !nonce || !caller || !service_signature) {
      return sendDecision(res, 'REJECTED', 'Missing required fields', REJECTION_TAXONOMY.INVALID_SCHEMA, trace_id);
    }

    if (replayCache.has(nonce)) {
      return sendDecision(res, 'REJECTED', 'Replay detected', REJECTION_TAXONOMY.REPLAY_DETECTED, trace_id);
    }
    replayCache.add(nonce);

    const timeDiff = Math.abs(Date.now() - timestamp);
    if (timeDiff > 30000) {
      return sendDecision(res, 'REJECTED', 'Timestamp expired', REJECTION_TAXONOMY.TIMESTAMP_EXPIRED, trace_id);
    }

    const callerData = { action, data, trace_id, execution_id, timestamp, nonce, caller };
    const callerSecret = process.env[`${caller.toUpperCase()}_HMAC_SECRET`];
    if (!callerSecret || !verifyHMAC(callerData, service_signature, callerSecret)) {
      return sendDecision(res, 'REJECTED', 'Invalid caller signature', REJECTION_TAXONOMY.INVALID_SIGNATURE, trace_id);
    }

    await logToPravah(trace_id, execution_id, 'executer', 'execution_started', { action, data });

    const result = {
      action,
      data,
      executed_at: Date.now()
    };

    await logToPravah(trace_id, execution_id, 'executer', 'execution_completed', { result });

    return sendDecision(res, 'APPROVED', 'Execution successful', null, trace_id);

  } catch (error) {
    console.error(error);
    await logToPravah(trace_id || uuidv4(), execution_id || uuidv4(), 'executer', 'execution_failed', { error: error.message });
    return sendDecision(res, 'REJECTED', 'Execution failed', REJECTION_TAXONOMY.DEPENDENCY_FAILURE, trace_id || uuidv4());
  }
});

async function sendDecision(res, decision, reason_code, rejection_taxonomy, trace_id) {
  const response = {
    decision_version: process.env.DECISION_VERSION,
    schema_version: process.env.SCHEMA_VERSION,
    trace_id,
    policy_version: process.env.POLICY_VERSION,
    decision,
    reason_code,
    rejection_taxonomy,
    timestamp: Date.now(),
    service_signature: ''
  };
  response.service_signature = generateHMAC(response, EXECUTER_HMAC_SECRET);

  const status = decision === 'APPROVED' ? 200 : 403;
  res.status(status).json(response);
}

async function logToPravah(trace_id, execution_id, service, event_type, data) {
  try {
    const event = {
      event_id: uuidv4(),
      trace_id,
      execution_id,
      schema_version: process.env.SCHEMA_VERSION,
      timestamp: Date.now(),
      service,
      event_type,
      data: JSON.stringify(data)
    };
    event.service_signature = generateHMAC(event, EXECUTER_HMAC_SECRET);

    await fetch(`${PRAVAH_URL}/log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(event)
    });
  } catch (error) {
    console.error('Failed to log to Pravah:', error);
  }
}

app.listen(PORT, () => {
  console.log(`Executer service running on http://localhost:${PORT}`);
});
