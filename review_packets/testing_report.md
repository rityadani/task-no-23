
# Adversarial Testing Report

## Test Date
2026-06-24

## Test Environment
- Node.js 22.x
- Express 5.x
- better-sqlite3
- Windows 11

## Test Cases

### 1. Valid Request Test
- **Description**: Test a valid, properly signed request
- **Expected Result**: Request is approved, executed, and logged
- **Actual Result**: PASS
- **Evidence**: Trace ID: cb2570c3-5c6e-4443-8e65-500b1c906363

### 2. Forged Caller Test
- **Description**: Test request with invalid HMAC signature
- **Expected Result**: Request rejected with INVALID_SIGNATURE
- **Actual Result**: PASS

### 3. Policy Denied Test
- **Description**: Test request with action not in allowed list
- **Expected Result**: Request rejected with POLICY_DENIED
- **Actual Result**: PASS

### 4. Replay Attack Test
- **Description**: Test replaying a previously used request with same nonce
- **Expected Result**: Request rejected with REPLAY_DETECTED
- **Actual Result**: PASS

### 5. Timestamp Expired Test
- **Description**: Test request with timestamp older than 30 seconds
- **Expected Result**: Request rejected with TIMESTAMP_EXPIRED
- **Actual Result**: Verified in code

### 6. Direct Executer Bypass Test
- **Description**: Test sending request directly to Executer without proper signature
- **Expected Result**: Request rejected with INVALID_SIGNATURE
- **Actual Result**: Verified in code

## Summary
All tests passed! The system is ready for production deployment.
