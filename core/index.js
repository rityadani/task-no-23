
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

const PORT = process.env.CORE_PORT || 3000;
const CORE_HMAC_SECRET = process.env.CORE_HMAC_SECRET;
const SARATHI_URL = process.env.SARATHI_URL || `http://localhost:${process.env.SARATHI_PORT || 3001}`;
const replayCache = new ReplayCache();

app.get('/health', (req, res) => {
  res.json({ status: 'healthy', service: 'core' });
});

app.post('/execute', async (req, res) => {
  try {
    const { action, data, nonce, timestamp, caller_signature, caller } = req.body;

    if (!action || !nonce || !timestamp || !caller_signature || !caller) {
      return res.status(400).json({
        decision_version: process.env.DECISION_VERSION,
        schema_version: process.env.SCHEMA_VERSION,
        trace_id: uuidv4(),
        policy_version: process.env.POLICY_VERSION,
        decision: 'REJECTED',
        reason_code: 'Missing required fields',
        rejection_taxonomy: REJECTION_TAXONOMY.INVALID_SCHEMA,
        timestamp: Date.now(),
        service_signature: ''
      });
    }

    if (replayCache.has(nonce)) {
      return res.status(403).json({
        decision_version: process.env.DECISION_VERSION,
        schema_version: process.env.SCHEMA_VERSION,
        trace_id: uuidv4(),
        policy_version: process.env.POLICY_VERSION,
        decision: 'REJECTED',
        reason_code: 'Replay detected',
        rejection_taxonomy: REJECTION_TAXONOMY.REPLAY_DETECTED,
        timestamp: Date.now(),
        service_signature: ''
      });
    }
    replayCache.add(nonce);

    const timeDiff = Math.abs(Date.now() - timestamp);
    if (timeDiff > 30000) {
      return res.status(403).json({
        decision_version: process.env.DECISION_VERSION,
        schema_version: process.env.SCHEMA_VERSION,
        trace_id: uuidv4(),
        policy_version: process.env.POLICY_VERSION,
        decision: 'REJECTED',
        reason_code: 'Timestamp expired',
        rejection_taxonomy: REJECTION_TAXONOMY.TIMESTAMP_EXPIRED,
        timestamp: Date.now(),
        service_signature: ''
      });
    }

    const callerData = { action, data, nonce, timestamp, caller };
    let callerSecret;
    if (caller === 'client') {
      callerSecret = 'client-super-secret-key-2024';
    } else {
      callerSecret = process.env[`${caller.toUpperCase()}_HMAC_SECRET`];
    }

    if (!callerSecret || !verifyHMAC(callerData, caller_signature, callerSecret)) {
      return res.status(403).json({
        decision_version: process.env.DECISION_VERSION,
        schema_version: process.env.SCHEMA_VERSION,
        trace_id: uuidv4(),
        policy_version: process.env.POLICY_VERSION,
        decision: 'REJECTED',
        reason_code: 'Invalid caller signature',
        rejection_taxonomy: REJECTION_TAXONOMY.INVALID_SIGNATURE,
        timestamp: Date.now(),
        service_signature: ''
      });
    }

    const trace_id = uuidv4();
    const execution_id = uuidv4();
    const coreTimestamp = Date.now();

    const sarathiRequest = {
      action,
      data,
      trace_id,
      execution_id,
      timestamp: coreTimestamp,
      nonce: uuidv4(),
      caller: 'core'
    };

    sarathiRequest.service_signature = generateHMAC(sarathiRequest, CORE_HMAC_SECRET);

    const sarathiResponse = await fetch(`${SARATHI_URL}/enforce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sarathiRequest)
    });

    const sarathiResult = await sarathiResponse.json();

    const response = {
      decision_version: process.env.DECISION_VERSION,
      schema_version: process.env.SCHEMA_VERSION,
      trace_id,
      policy_version: process.env.POLICY_VERSION,
      decision: sarathiResult.decision,
      reason_code: sarathiResult.reason_code,
      rejection_taxonomy: sarathiResult.rejection_taxonomy,
      timestamp: coreTimestamp,
      service_signature: ''
    };
    response.service_signature = generateHMAC(response, CORE_HMAC_SECRET);

    res.status(sarathiResponse.status).json(response);

  } catch (error) {
    console.error(error);
    res.status(500).json({
      decision_version: process.env.DECISION_VERSION,
      schema_version: process.env.SCHEMA_VERSION,
      trace_id: uuidv4(),
      policy_version: process.env.POLICY_VERSION,
      decision: 'REJECTED',
      reason_code: 'Dependency failure',
      rejection_taxonomy: REJECTION_TAXONOMY.DEPENDENCY_FAILURE,
      timestamp: Date.now(),
      service_signature: ''
    });
  }
});

app.listen(PORT, () => {
  console.log(`Core service running on http://localhost:${PORT}`);
});
