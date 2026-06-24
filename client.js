
const { v4: uuidv4 } = require('uuid');
const { generateHMAC } = require('./utils/crypto');
const fetch = require('node-fetch');
require('dotenv').config();

const CLIENT_SECRET = 'client-super-secret-key-2024';
const CORE_URL = `http://localhost:${process.env.CORE_PORT || 3000}`;
const PRAVAH_URL = `http://localhost:${process.env.PRAVAH_PORT || 3003}`;

async function testValidRequest(request) {
  console.log('=== Testing Valid Request ===');

  const response = await fetch(`${CORE_URL}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request)
  });

  const result = await response.json();
  console.log('Response:', JSON.stringify(result, null, 2));
  console.log('Valid request test:', result.decision === 'APPROVED' ? 'PASS' : 'FAIL');
  
  if (result.decision === 'APPROVED') {
    console.log('Reconstructing trace with trace_id:', result.trace_id);
    const traceResponse = await fetch(`${PRAVAH_URL}/replay/${result.trace_id}`);
    const trace = await traceResponse.json();
    console.log('Reconstructed trace:', JSON.stringify(trace, null, 2));
  }
  
  return result;
}

async function testForgedCaller() {
  console.log('\n=== Testing Forged Caller ===');
  
  const request = {
    action: 'create',
    data: { name: 'forged item' },
    nonce: uuidv4(),
    timestamp: Date.now(),
    caller: 'client'
  };
  request.caller_signature = generateHMAC(request, 'wrong-secret');

  const response = await fetch(`${CORE_URL}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request)
  });

  const result = await response.json();
  console.log('Response:', JSON.stringify(result, null, 2));
  console.log('Forged caller test:', result.rejection_taxonomy === 'INVALID_SIGNATURE' ? 'PASS' : 'FAIL');
}

async function testPolicyDenied() {
  console.log('\n=== Testing Policy Denied ===');
  
  const request = {
    action: 'invalid_action',
    data: { name: 'test item' },
    nonce: uuidv4(),
    timestamp: Date.now(),
    caller: 'client'
  };
  request.caller_signature = generateHMAC(request, CLIENT_SECRET);

  const response = await fetch(`${CORE_URL}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request)
  });

  const result = await response.json();
  console.log('Response:', JSON.stringify(result, null, 2));
  console.log('Policy denied test:', result.rejection_taxonomy === 'POLICY_DENIED' ? 'PASS' : 'FAIL');
}

async function testReplayAttack(validRequest) {
  console.log('\n=== Testing Replay Attack ===');
  
  const response = await fetch(`${CORE_URL}/execute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(validRequest)
  });

  const result = await response.json();
  console.log('Response:', JSON.stringify(result, null, 2));
  console.log('Replay attack test:', result.rejection_taxonomy === 'REPLAY_DETECTED' ? 'PASS' : 'FAIL');
}

async function runAllTests() {
  try {
    const validRequest = {
      action: 'create',
      data: { name: 'test item' },
      nonce: uuidv4(),
      timestamp: Date.now(),
      caller: 'client'
    };
    validRequest.caller_signature = generateHMAC(validRequest, CLIENT_SECRET);

    await testValidRequest(validRequest);
    await testForgedCaller();
    await testPolicyDenied();
    await testReplayAttack(validRequest);
  } catch (error) {
    console.error('Error running tests:', error);
  }
}

runAllTests();
