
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

const PORT = process.env.SARATHI_PORT || 3001;
const SARATHI_HMAC_SECRET = process.env.SARATHI_HMAC_SECRET;
const EXECUTER_URL = process.env.EXECUTER_URL || `http://localhost:${process.env.EXECUTER_PORT || 3002}`;
const PRAVAH_URL = process.env.PRAVAH_URL || `http://localhost:${process.env.PRAVAH_PORT || 3003}`;
const replayCache = new ReplayCache();

const ALLOWED_ACTIONS = ['create', 'read', 'update', 'delete'];

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'sarathi' });
});

app.post('/enforce', async (req, res) => {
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

    if (!ALLOWED_ACTIONS.includes(action)) {
      await logToPravah(trace_id, execution_id, 'sarathi', 'decision_rejected', { action, reason: 'Action not allowed' });
      return sendDecision(res, 'REJECTED', 'Action not allowed by policy', REJECTION_TAXONOMY.POLICY_DENIED, trace_id);
    }

    await logToPravah(trace_id, execution_id, 'sarathi', 'decision_approved', { action, data });

    const executerRequest = {
      action,
      data,
      trace_id,
      execution_id,
      timestamp: Date.now(),
      nonce: uuidv4(),
      caller: 'sarathi'
    };
    executerRequest.service_signature = generateHMAC(executerRequest, SARATHI_HMAC_SECRET);

    const executerResponse = await fetch(`${EXECUTER_URL}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(executerRequest)
    });

    const executerResult = await executerResponse.json();

    return sendDecision(res, executerResult.decision, executerResult.reason_code, executerResult.rejection_taxonomy, trace_id);

  } catch (error) {
    console.error(error);
    return sendDecision(res, 'REJECTED', 'Dependency failure', REJECTION_TAXONOMY.DEPENDENCY_FAILURE, uuidv4());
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
  response.service_signature = generateHMAC(response, SARATHI_HMAC_SECRET);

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
    event.service_signature = generateHMAC(event, SARATHI_HMAC_SECRET);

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
  console.log(`Sarathi service running on http://localhost:${PORT}`);
});
