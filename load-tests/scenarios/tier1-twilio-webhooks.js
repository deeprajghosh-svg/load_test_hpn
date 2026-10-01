import http from 'k6/http';
import { check, group } from 'k6';
import { CONFIG } from '../config.js';
import { generateLoadTestSummary } from '../utils/reporter.js';

const VUS = parseInt(__ENV.VUS || '2');

export const options = {
  vus: VUS,
  duration: __ENV.DURATION || '5s',
  thresholds: {
    // Voice SLA < 200ms, SMS SLA < 250ms
    'http_req_duration{type:voice_webhook}': ['p(95)<200'],
    'http_req_duration{type:sms_webhook}': ['p(95)<250'],
    http_req_failed: ['rate<0.05'],
  },
};

export default function () {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };

  group('Twilio Voice Call Routing Webhook', function () {
    const voicePayload = {
      CallSid: `CA${Math.random().toString(36).substring(2, 15)}`,
      From: '+15551234567',
      To: '+15559876543',
      CallStatus: 'ringing',
      Direction: 'inbound',
    };

    const voiceRes = http.post(
      `${CONFIG.BASE_URL}/v1/twilio/voice-webhook`,
      voicePayload,
      { headers, tags: { type: 'voice_webhook' } }
    );

    check(voiceRes, {
      'Voice webhook responded (200 or 400/404)': (r) =>
        [200, 201, 400, 404].includes(r.status),
      'Voice latency < 200ms': (r) => r.timings.duration < 200,
    });
  });

  group('Twilio Inbound SMS Webhook', function () {
    const smsPayload = {
      MessageSid: `SM${Math.random().toString(36).substring(2, 15)}`,
      From: '+15551234567',
      To: '+15559876543',
      Body: 'YES',
      SmsStatus: 'received',
    };

    const smsRes = http.post(
      `${CONFIG.BASE_URL}/v1/twilio/sms-webhook`,
      smsPayload,
      { headers, tags: { type: 'sms_webhook' } }
    );

    check(smsRes, {
      'SMS webhook responded (200 or 400/404)': (r) =>
        [200, 201, 400, 404].includes(r.status),
      'SMS latency < 250ms': (r) => r.timings.duration < 250,
    });
  });
}

export function handleSummary(data) {
  return generateLoadTestSummary(data, {
    scenarioName: 'Tier 1: Twilio Low-Latency Webhooks Test',
    targetVUs: VUS,
  });
}
