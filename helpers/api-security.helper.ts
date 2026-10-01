import { APIRequestContext, APIResponse, expect } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

export interface SecurityFinding {
  id: string;
  category: 'Broken Authentication' | 'Broken Object Level Authorization (BOLA/IDOR)' | 'Broken Function Level Authorization (BFLA/RBAC)' | 'Injection & Input Validation' | 'Security Misconfiguration / Info Leak';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  endpoint: string;
  method: string;
  description: string;
  expected: string;
  actual: string;
  status: 'PASSED' | 'FAILED';
  remediation?: string;
}

export class ApiSecurityHelper {
  public baseUrl: string;
  public static findings: SecurityFinding[] = [];

  constructor(baseUrl: string = 'https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net') {
    this.baseUrl = baseUrl;
  }

  /**
   * Log a security test finding
   */
  static recordFinding(finding: SecurityFinding) {
    this.findings.push(finding);
  }

  /**
   * Get all accumulated findings
   */
  static getFindings(): SecurityFinding[] {
    return this.findings;
  }

  /**
   * Clears accumulated findings
   */
  static clearFindings() {
    this.findings = [];
  }

  /**
   * Authenticate and get token via API
   */
  async loginAndGetToken(
    apiContext: APIRequestContext,
    email: string,
    pass: string,
    otp: string = '733702'
  ): Promise<{ token: string; companyId?: number | string; user?: any }> {
    const loginRes = await apiContext.post(`${this.baseUrl}/v1/auth/login`, {
      data: { email, password: pass },
      headers: { 'Content-Type': 'application/json' },
    });

    const verifyRes = await apiContext.post(`${this.baseUrl}/v1/auth/verify-otp`, {
      data: { email, otp },
      headers: { 'Content-Type': 'application/json' },
    });

    const verifyBody = await verifyRes.json().catch(() => ({}));
    const data = verifyBody.data || verifyBody;

    const token =
      data.accessToken ||
      data.token ||
      verifyBody.accessToken ||
      '';

    let companyId =
      data.company?.[0]?.id ||
      data.groups?.[0]?.company?.companyId ||
      data.companyId ||
      data.user?.companyId ||
      verifyBody.companyId;

    if (!companyId && token && token.includes('.')) {
      try {
        const payloadBase64 = token.split('.')[1];
        const payloadJson = JSON.parse(Buffer.from(payloadBase64, 'base64').toString('utf-8'));
        companyId = payloadJson.companyId || payloadJson.cid || payloadJson.company_id || payloadJson.company || payloadJson.id;
      } catch (e) {}
    }

    return { token, companyId, user: data.user };
  }

  /**
   * Load test accounts from data files
   */
  loadContractorAccounts(): Array<{ email: string; companyId?: number; trade?: string }> {
    const accounts: Array<{ email: string; companyId?: number; trade?: string }> = [];

    // Try pincode-03282.json
    const p3282 = path.resolve(process.cwd(), 'data/pincode-03282.json');
    if (fs.existsSync(p3282)) {
      const data = JSON.parse(fs.readFileSync(p3282, 'utf8'));
      (data.registeredAccounts || []).forEach((a: any) => {
        if (a.email) accounts.push(a);
      });
    }

    // Try pincode-04097.json
    const p4097 = path.resolve(process.cwd(), 'data/pincode-04097.json');
    if (fs.existsSync(p4097)) {
      const data = JSON.parse(fs.readFileSync(p4097, 'utf8'));
      (data.registeredAccounts || []).forEach((a: any) => {
        if (a.email && !accounts.find((acc) => acc.email === a.email)) accounts.push(a);
      });
    }

    return accounts;
  }

  /**
   * Verify response does not leak internal stack traces or database errors
   */
  assertNoInformationLeakage(resBodyText: string, endpoint: string, method: string) {
    const leakSignatures = [
      /TypeError:/i,
      /ReferenceError:/i,
      /SyntaxError:/i,
      /UnhandledPromiseRejection/i,
      /SequelizeDatabaseError/i,
      /TypeORM/i,
      /node_modules/i,
      /SELECT .* FROM/i,
      /INSERT INTO/i,
      /UPDATE .* SET/i,
      /PostgresError/i,
      /MongoError/i,
      /at [a-zA-Z0-9_\.]+\s+\([^\)]+\.js:\d+:\d+\)/i,
    ];

    for (const signature of leakSignatures) {
      if (signature.test(resBodyText)) {
        ApiSecurityHelper.recordFinding({
          id: `SEC-LEAK-${Date.now()}`,
          category: 'Security Misconfiguration / Info Leak',
          severity: 'MEDIUM',
          endpoint,
          method,
          description: `API response exposed internal server debug/stack trace matching ${signature}`,
          expected: 'Clean standard JSON error response (e.g. { statusCode, message }) without stack trace',
          actual: resBodyText.slice(0, 300),
          status: 'FAILED',
          remediation: 'Disable detailed error stack traces and internal database errors in production/staging environments.',
        });
        expect(resBodyText, `Endpoint ${method} ${endpoint} must not leak stack traces or raw SQL queries`).not.toMatch(signature);
      }
    }
  }
}
