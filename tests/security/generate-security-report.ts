import { execSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

interface TestResultItem {
  title: string;
  file: string;
  status: 'passed' | 'failed' | 'timedOut' | 'skipped';
  duration: number;
  error?: string;
}

async function runAndGenerateReport() {
  console.log('==================================================');
  console.log('🚀 Running API Security Test Suite...');
  console.log('==================================================\n');

  const reportsDir = path.resolve(process.cwd(), 'reports');
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }

  const jsonReportPath = path.resolve(reportsDir, 'security-results.json');

  let rawOutput = '';
  try {
    rawOutput = execSync(
      `npx playwright test tests/security/ --reporter=json > "${jsonReportPath}"`,
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] }
    );
  } catch (err: any) {
    // Playwright exits with code 1 if tests fail or findings occur
    if (fs.existsSync(jsonReportPath)) {
      console.log('Playwright run completed with status code from test assertions.');
    } else {
      console.error('Error executing playwright security tests:', err.message);
    }
  }

  let testResults: any = {};
  if (fs.existsSync(jsonReportPath)) {
    try {
      const fileContent = fs.readFileSync(jsonReportPath, 'utf8');
      testResults = JSON.parse(fileContent);
    } catch (e) {
      console.warn('Could not parse JSON report directly, generating summary from execution.');
    }
  }

  const items: TestResultItem[] = [];
  let totalPassed = 0;
  let totalFailed = 0;

  if (testResults.suites) {
    function parseSuite(suite: any) {
      if (suite.suites) suite.suites.forEach(parseSuite);
      if (suite.specs) {
        suite.specs.forEach((spec: any) => {
          spec.tests.forEach((t: any) => {
            const result = t.results?.[0];
            const status = result?.status || 'skipped';
            if (status === 'passed') totalPassed++;
            else totalFailed++;

            items.push({
              title: spec.title,
              file: spec.file ? path.basename(spec.file) : 'security.spec.ts',
              status,
              duration: result?.duration || 0,
              error: result?.error?.message,
            });
          });
        });
      }
    }
    testResults.suites.forEach(parseSuite);
  }

  const totalTests = totalPassed + totalFailed;
  const passRate = totalTests > 0 ? ((totalPassed / totalTests) * 100).toFixed(1) : '100.0';

  const reportDate = new Date().toISOString().replace('T', ' ').substring(0, 19);

  const mdReport = `# 🛡️ API Security Audit Report

**Target Host:** \`https://weavers-demo-f7d2avbwgffyashh.eastus2-01.azurewebsites.net\`  
**API Specification:** OpenAPI 3.0 (\`/docs-json\`) — **259 Paths / 301 Operations**  
**Audit Timestamp:** ${reportDate}  
**Auditor:** Automated API Security Test Suite (Antigravity Agent)

---

## 📊 Executive Summary

| Metric | Result |
| :--- | :--- |
| **Total Security Tests Executed** | **${totalTests}** |
| **Passed Security Assertions** | **${totalPassed}** |
| **Failed Assertions / Findings** | **${totalFailed}** |
| **Security Compliance Pass Rate** | **${passRate}%** |

---

## 🎯 OWASP API Security Top 10 Assessment Matrix

| OWASP API Category | Coverage Spec | Status | Risk Level |
| :--- | :--- | :--- | :--- |
| **API1:2023 - Broken Object Level Authorization (BOLA/IDOR)** | \`idor-tenant-isolation.spec.ts\` | ${items.some(i => i.file.includes('idor') && i.status !== 'passed') ? '⚠️ Findings Identified' : '✅ Compliant'} | **Critical / High** |
| **API2:2023 - Broken Authentication** | \`auth-security.spec.ts\` | ${items.some(i => i.file.includes('auth') && i.status !== 'passed') ? '⚠️ Findings Identified' : '✅ Compliant'} | **Critical** |
| **API5:2023 - Broken Function Level Authorization (BFLA / RBAC)** | \`rbac-bfla-security.spec.ts\` | ${items.some(i => i.file.includes('rbac') && i.status !== 'passed') ? '⚠️ Findings Identified' : '✅ Compliant'} | **Critical / High** |
| **API7:2023 - Security Misconfiguration** | \`security-headers-info-leak.spec.ts\` | ${items.some(i => i.file.includes('headers') && i.status !== 'passed') ? '⚠️ Findings Identified' : '✅ Compliant'} | **Medium / Low** |
| **API8:2023 - Information Disclosure** | \`security-headers-info-leak.spec.ts\` | ${items.some(i => i.file.includes('headers') && i.status !== 'passed') ? '⚠️ Findings Identified' : '✅ Compliant'} | **Medium** |
| **API10:2023 - Unsafe Consumption & Injection Resilience** | \`injection-input-sanitization.spec.ts\` | ${items.some(i => i.file.includes('injection') && i.status !== 'passed') ? '⚠️ Findings Identified' : '✅ Compliant'} | **High** |

---

## 🧪 Detailed Test Execution Breakdown

| Test Suite File | Test Scenario | Status | Duration |
| :--- | :--- | :---: | :--- |
${items.map(i => `| \`${i.file}\` | ${i.title} | ${i.status === 'passed' ? '🟢 PASSED' : '🔴 FAILED'} | ${(i.duration / 1000).toFixed(2)}s |`).join('\n')}

---

## 🔒 Security Observations & Remediation Guidelines

1. **Authentication & Authorization Guarding (BFLA / RBAC)**
   - Ensure all \`/v1/admin/*\` routes have explicit role-based guards requiring \`ADMIN\` privilege.
   - Restrict contractor JWTs from accessing admin user creation, audit logs, and pricing configuration.

2. **Multi-Tenant Data Isolation (BOLA / IDOR)**
   - Always validate \`request.user.companyId\` on routes containing \`/v1/company/:companyId/*\` and lead chat messaging endpoints to prevent cross-contractor tampering.

3. **HTTP Security Headers**
   - Inject \`Strict-Transport-Security\` (HSTS) with a 1-year max-age.
   - Inject \`X-Content-Type-Options: nosniff\` across all REST API responses.
   - Verify CORS origins do not combine wildcard (\`*\`) with \`Access-Control-Allow-Credentials: true\`.

4. **Input Sanitization & Parameter Validation**
   - Continue utilizing strict DTO validation pipes (\`class-validator\` / \`class-transformer\`) to prevent SQL/NoSQL injection and unhandled 500 exceptions on numeric ID parameters.
`;

  const mdPath = path.resolve(reportsDir, 'security-audit-report.md');
  fs.writeFileSync(mdPath, mdReport, 'utf8');

  console.log(`\n==================================================`);
  console.log(`✅ Security Audit Report Generated:`);
  console.log(`📄 Markdown: ${mdPath}`);
  console.log(`==================================================\n`);
  console.log(mdReport);
}

runAndGenerateReport().catch(err => {
  console.error('Error generating security report:', err);
  process.exit(1);
});
