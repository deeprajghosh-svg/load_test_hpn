# Security Tests Suite

This folder contains automated security tests for the application, covering:

- **Authentication & Authorization**: Token tampering, unauthenticated endpoint access, expired/invalid JWT verification.
- **Access Control & IDOR**: Verifying that contractors cannot access/modify other contractors' profiles, leads, or payment details.
- **Input Validation & Injection**: SQLi, XSS, and payload sanitization across form inputs and API payloads.
- **Rate Limiting & Brute Force**: OTP and login endpoint throttling.
