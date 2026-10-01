// load-tests/final-load/enhanced-reporter.js

/**
 * Generates Enterprise HTML, Markdown, and Console reports including:
 * - Peak Throughput (RPS) and Max VUs
 * - Targets with Pass/Fail next to every percentile
 * - Full Per-Endpoint breakdown table (Req/sec, Avg, p90, p95, p99, Max, Failures, SLA Status)
 */
export function generateLifecycleSummary(data, options = {}) {
  const scenarioName = options.scenarioName || 'HPN Contractor Lifecycle Load Test';
  const targetVUs = options.targetVUs || 6;
  const reportPrefix = options.reportPrefix || 'lifecycle-load';

  const m = data.metrics || {};
  const totalReqs = m.http_reqs ? Math.round(m.http_reqs.values.count || 0) : 0;
  const avgRps = m.http_reqs ? (m.http_reqs.values.rate || 0).toFixed(1) : '0';
  const failedRate = m.http_req_failed ? ((m.http_req_failed.values.rate || 0) * 100).toFixed(2) : '0.00';
  const failedCount = m.http_req_failed ? Math.round(m.http_req_failed.values.passes || 0) : 0;
  const passedReqs = totalReqs - failedCount;

  // Latency metrics
  const durationAvg = m.http_req_duration ? (m.http_req_duration.values.avg || 0).toFixed(1) : '0';
  const durationMed = m.http_req_duration ? (m.http_req_duration.values.med || 0).toFixed(1) : '0';
  const durationP90 = m.http_req_duration ? (m.http_req_duration.values['p(90)'] || 0).toFixed(1) : '0';
  const durationP95 = m.http_req_duration ? (m.http_req_duration.values['p(95)'] || 0).toFixed(1) : '0';
  const durationP99 = m.http_req_duration ? (m.http_req_duration.values['p(99)'] || 0).toFixed(1) : '0';
  const durationMax = m.http_req_duration ? (m.http_req_duration.values.max || 0).toFixed(1) : '0';
  const durationMin = m.http_req_duration ? (m.http_req_duration.values.min || 0).toFixed(1) : '0';

  const maxVUs = m.vus_max ? Math.round(m.vus_max.values.max || m.vus_max.values.value || targetVUs) : targetVUs;
  const totalIterations = m.iterations ? Math.round(m.iterations.values.count || 0) : 0;

  // SLA Thresholds
  const SLA = {
    avg: 1500,
    p50: 1000,
    p90: 2000,
    p95: 3000,
    p99: 5000,
    failRate: 2.0,
  };

  const isBroken = parseFloat(failedRate) >= 5.0 || parseFloat(durationP95) >= SLA.p95 * 1.5;
  const isDegraded = !isBroken && (parseFloat(failedRate) > SLA.failRate || parseFloat(durationP95) > SLA.p95);

  let statusBadge = '✅ STABLE (Within SLA)';
  let statusColor = '#10b981';
  let statusVerdict = 'PASS';

  if (isBroken) {
    statusBadge = '🚨 CRITICAL (SLA Breached / Breaking Point)';
    statusColor = '#ef4444';
    statusVerdict = 'FAIL';
  } else if (isDegraded) {
    statusBadge = '⚠️ DEGRADED (Approaching Limit)';
    statusColor = '#f59e0b';
    statusVerdict = 'WARN';
  }

  // Extract Tagged Per-Endpoint Metrics
  const endpointKeys = Object.keys(m).filter((k) => k.startsWith('http_req_duration{type:'));
  const endpoints = endpointKeys.map((key) => {
    const typeMatch = key.match(/type:([^}]+)/);
    const typeName = typeMatch ? typeMatch[1] : key;
    const metric = m[key].values || {};
    
    // Check custom counter first, fallback to trend count
    const counterKey = `req_${typeName}`;
    const count = m[counterKey] ? Math.round(m[counterKey].values.count || 0) : (metric.count || (metric.avg > 0 ? 1 : 0));
    const rps = m.http_reqs && m.http_reqs.values.rate && totalReqs > 0 ? ((count / totalReqs) * m.http_reqs.values.rate).toFixed(1) : '0';
    const avg = (metric.avg || 0).toFixed(1);
    const p50 = (metric.med || metric['p(50)'] || metric.avg || 0).toFixed(1);
    const p90 = (metric['p(90)'] || 0).toFixed(1);
    const p95 = (metric['p(95)'] || 0).toFixed(1);
    const p99 = (metric['p(99)'] || 0).toFixed(1);
    const max = (metric.max || 0).toFixed(1);
    const isPass = parseFloat(p95) <= SLA.p95;

    return {
      name: typeName,
      count,
      rps,
      avg,
      p50,
      p90,
      p95,
      p99,
      max,
      isPass,
    };
  });

  // Filter and sort endpoints by count descending
  endpoints.sort((a, b) => b.count - a.count);

  // 1. Terminal Output
  const textSummary = `
================================================================================
          HPN CONTRACTOR LIFECYCLE LOAD TEST REPORT & VERDICT
================================================================================
Scenario:              ${scenarioName}
Status Verdict:        ${statusBadge}
Peak Concurrency:      ${maxVUs} Concurrent Contractors
Total Requests:        ${totalReqs}
Throughput (RPS):      ${avgRps} req/sec
Total Iterations:      ${totalIterations}
Failure Rate:          ${failedRate}% (${failedCount} failed / ${passedReqs} passed)

--------------------------------------------------------------------------------
🎯 PERCENTILES & SLA TARGETS
--------------------------------------------------------------------------------
Metric              Observed       SLA Target     Result
• Average Latency:  ${durationAvg.padEnd(8)} ms  < ${SLA.avg} ms    ${parseFloat(durationAvg) <= SLA.avg ? '✅ PASS' : '❌ FAIL'}
• p(50) (Median):   ${durationMed.padEnd(8)} ms  < ${SLA.p50} ms    ${parseFloat(durationMed) <= SLA.p50 ? '✅ PASS' : '❌ FAIL'}
• p(90) Latency:    ${durationP90.padEnd(8)} ms  < ${SLA.p90} ms    ${parseFloat(durationP90) <= SLA.p90 ? '✅ PASS' : '❌ FAIL'}
• p(95) Latency:    ${durationP95.padEnd(8)} ms  < ${SLA.p95} ms    ${parseFloat(durationP95) <= SLA.p95 ? '✅ PASS' : '❌ FAIL'}
• p(99) Latency:    ${durationP99.padEnd(8)} ms  < ${SLA.p99} ms    ${parseFloat(durationP99) <= SLA.p99 ? '✅ PASS' : '❌ FAIL'}
• Max Latency:      ${durationMax.padEnd(8)} ms  -              ℹ️
• Failure Rate:     ${failedRate.padEnd(8)} %   < ${SLA.failRate}%      ${parseFloat(failedRate) <= SLA.failRate ? '✅ PASS' : '❌ FAIL'}

--------------------------------------------------------------------------------
📋 PER-ENDPOINT BREAKDOWN TABLE
--------------------------------------------------------------------------------
${'Endpoint / Operation'.padEnd(24)} ${'Reqs'.padEnd(7)} ${'RPS'.padEnd(7)} ${'Avg(ms)'.padEnd(9)} ${'p50(ms)'.padEnd(9)} ${'p90(ms)'.padEnd(9)} ${'p95(ms)'.padEnd(9)} ${'p99(ms)'.padEnd(9)} ${'Max(ms)'.padEnd(9)} Status
${'-'.repeat(110)}
${endpoints
  .map(
    (e) =>
      `${e.name.padEnd(24)} ${String(e.count).padEnd(7)} ${String(e.rps).padEnd(7)} ${String(e.avg).padEnd(9)} ${String(e.p50).padEnd(9)} ${String(e.p90).padEnd(9)} ${String(e.p95).padEnd(9)} ${String(e.p99).padEnd(9)} ${String(e.max).padEnd(9)} ${e.isPass ? '✅ PASS' : '❌ FAIL'}`
  )
  .join('\n')}
================================================================================
`;

  // 2. Markdown Report
  const mdSummary = `# 🚀 HPN Contractor Lifecycle Load Test Report: ${scenarioName}

**Date:** ${new Date().toISOString()}  
**Target Load:** ${maxVUs} Concurrent Contractors  
**Verdict:** **${statusBadge}**

---

## 🎯 Executive Summary & Targets vs Percentiles

| Metric | Target SLA | Observed Value | Status |
| :--- | :--- | :--- | :--- |
| **Peak Concurrency** | \`${targetVUs} VUs\` | **${maxVUs} VUs** | ✅ Met |
| **Peak Throughput** | - | **${avgRps} req/sec** | ℹ️ Active |
| **Total Requests** | - | **${totalReqs}** | ℹ️ Total |
| **Failure Rate** | \`< ${SLA.failRate}%\` | **${failedRate}%** (${failedCount} errors) | ${parseFloat(failedRate) <= SLA.failRate ? '✅ PASS' : '❌ FAIL'} |
| **Average Latency** | \`< ${SLA.avg} ms\` | **${durationAvg} ms** | ${parseFloat(durationAvg) <= SLA.avg ? '✅ PASS' : '❌ FAIL'} |
| **p(50) (Median)** | \`< ${SLA.p50} ms\` | **${durationMed} ms** | ${parseFloat(durationMed) <= SLA.p50 ? '✅ PASS' : '❌ FAIL'} |
| **p(90) Latency** | \`< ${SLA.p90} ms\` | **${durationP90} ms** | ${parseFloat(durationP90) <= SLA.p90 ? '✅ PASS' : '❌ FAIL'} |
| **p(95) Latency** | \`< ${SLA.p95} ms\` | **${durationP95} ms** | ${parseFloat(durationP95) <= SLA.p95 ? '✅ PASS' : '❌ FAIL'} |
| **p(99) Latency** | \`< ${SLA.p99} ms\` | **${durationP99} ms** | ${parseFloat(durationP99) <= SLA.p99 ? '✅ PASS' : '❌ FAIL'} |
| **Max Latency** | - | **${durationMax} ms** | ℹ️ Peak |

---

## 📋 Per-Endpoint Performance Table

| Endpoint / Operation | Total Requests | Req/sec | Avg (ms) | p(50) (ms) | p(90) (ms) | p(95) (ms) | p(99) (ms) | Max (ms) | SLA Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
${endpoints
  .map(
    (e) =>
      `| \`${e.name}\` | ${e.count} | ${e.rps} | ${e.avg} | ${e.p50} | ${e.p90} | ${e.p95} | ${e.p99} | ${e.max} | ${e.isPass ? '🟢 PASS' : '🔴 FAIL'} |`
  )
  .join('\n')}

---

## 🔍 Infrastructure Notes (Server & Database Side)
> *Note: For comprehensive server and database analysis, cross-reference this test window with Azure Monitor / AWS CloudWatch during \`${new Date().toISOString()}\`.*
`;

  // 3. HTML Dashboard
  const htmlReport = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${scenarioName} - Load Test Dashboard</title>
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --primary: #38bdf8;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
    }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); padding: 2rem; margin: 0; }
    .container { max-width: 1300px; margin: 0 auto; }
    .header { margin-bottom: 2rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem; }
    .header h1 { margin: 0 0 0.5rem 0; font-size: 2rem; color: var(--primary); }
    .verdict-banner { background: var(--card-bg); border-left: 6px solid ${statusColor}; padding: 1.25rem; border-radius: 8px; margin-bottom: 2rem; font-size: 1.15rem; font-weight: 600; display: flex; justify-content: space-between; align-items: center; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1.25rem; margin-bottom: 2rem; }
    .card { background: var(--card-bg); border: 1px solid var(--border); border-radius: 8px; padding: 1.25rem; }
    .kpi-title { font-size: 0.85rem; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.5rem; }
    .kpi-value { font-size: 2rem; font-weight: bold; }
    .kpi-sub { font-size: 0.85rem; color: var(--text-muted); margin-top: 0.35rem; }
    table { width: 100%; border-collapse: collapse; margin-top: 1rem; font-size: 0.95rem; }
    th, td { text-align: left; padding: 0.85rem 1rem; border-bottom: 1px solid var(--border); }
    th { background: rgba(0,0,0,0.2); color: var(--text-muted); font-size: 0.85rem; text-transform: uppercase; }
    tr:hover { background: rgba(255,255,255,0.02); }
    .badge { padding: 0.25rem 0.6rem; border-radius: 9999px; font-size: 0.75rem; font-weight: 600; }
    .badge-pass { background: rgba(16, 185, 129, 0.15); color: var(--success); }
    .badge-fail { background: rgba(239, 68, 68, 0.15); color: var(--danger); }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🚀 ${scenarioName}</h1>
      <p style="color: var(--text-muted); margin: 0;">Generated on: ${new Date().toUTCString()} | Target VUs: <strong>${maxVUs}</strong></p>
    </div>

    <div class="verdict-banner">
      <span>Status Verdict: ${statusBadge}</span>
      <span class="badge ${isBroken ? 'badge-fail' : 'badge-pass'}" style="font-size: 1rem; padding: 0.4rem 1rem;">${statusVerdict}</span>
    </div>

    <div class="grid">
      <div class="card">
        <div class="kpi-title">Peak Concurrency</div>
        <div class="kpi-value" style="color: var(--primary);">${maxVUs} <span style="font-size: 1rem; color: var(--text-muted);">VUs</span></div>
        <div class="kpi-sub">Total Iterations: ${totalIterations.toLocaleString()}</div>
      </div>
      <div class="card">
        <div class="kpi-title">Throughput (RPS)</div>
        <div class="kpi-value">${avgRps} <span style="font-size: 1rem; color: var(--text-muted);">req/s</span></div>
        <div class="kpi-sub">Total requests: ${totalReqs.toLocaleString()}</div>
      </div>
      <div class="card">
        <div class="kpi-title">Failure Rate</div>
        <div class="kpi-value" style="color: ${parseFloat(failedRate) > SLA.failRate ? 'var(--danger)' : 'var(--success)'};">${failedRate}%</div>
        <div class="kpi-sub">${failedCount.toLocaleString()} failed / ${passedReqs.toLocaleString()} passed</div>
      </div>
      <div class="card">
        <div class="kpi-title">p(95) Response Time</div>
        <div class="kpi-value" style="color: ${parseFloat(durationP95) > SLA.p95 ? 'var(--danger)' : 'var(--success)'};">${durationP95} <span style="font-size: 1rem; color: var(--text-muted);">ms</span></div>
        <div class="kpi-sub">SLA Target: &lt; ${SLA.p95}ms</div>
      </div>
    </div>

    <div class="card" style="margin-bottom: 2rem;">
      <h3 style="margin-top: 0;">🎯 Targets with Pass / Fail Next to Percentiles</h3>
      <table>
        <thead>
          <tr>
            <th>Metric</th>
            <th>Observed Value</th>
            <th>Target SLA</th>
            <th>Result</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Average Latency</strong></td>
            <td>${durationAvg} ms</td>
            <td>&lt; ${SLA.avg} ms</td>
            <td><span class="badge ${parseFloat(durationAvg) <= SLA.avg ? 'badge-pass' : 'badge-fail'}">${parseFloat(durationAvg) <= SLA.avg ? 'PASSED' : 'FAILED'}</span></td>
          </tr>
          <tr>
            <td><strong>p(50) (Median)</strong></td>
            <td>${durationMed} ms</td>
            <td>&lt; ${SLA.p50} ms</td>
            <td><span class="badge ${parseFloat(durationMed) <= SLA.p50 ? 'badge-pass' : 'badge-fail'}">${parseFloat(durationMed) <= SLA.p50 ? 'PASSED' : 'FAILED'}</span></td>
          </tr>
          <tr>
            <td><strong>p(90) Latency</strong></td>
            <td>${durationP90} ms</td>
            <td>&lt; ${SLA.p90} ms</td>
            <td><span class="badge ${parseFloat(durationP90) <= SLA.p90 ? 'badge-pass' : 'badge-fail'}">${parseFloat(durationP90) <= SLA.p90 ? 'PASSED' : 'FAILED'}</span></td>
          </tr>
          <tr>
            <td><strong>p(95) Latency</strong></td>
            <td>${durationP95} ms</td>
            <td>&lt; ${SLA.p95} ms</td>
            <td><span class="badge ${parseFloat(durationP95) <= SLA.p95 ? 'badge-pass' : 'badge-fail'}">${parseFloat(durationP95) <= SLA.p95 ? 'PASSED' : 'FAILED'}</span></td>
          </tr>
          <tr>
            <td><strong>p(99) Latency</strong></td>
            <td>${durationP99} ms</td>
            <td>&lt; ${SLA.p99} ms</td>
            <td><span class="badge ${parseFloat(durationP99) <= SLA.p99 ? 'badge-pass' : 'badge-fail'}">${parseFloat(durationP99) <= SLA.p99 ? 'PASSED' : 'FAILED'}</span></td>
          </tr>
          <tr>
            <td><strong>Max Latency</strong></td>
            <td>${durationMax} ms</td>
            <td>-</td>
            <td><span class="badge badge-pass">INFORMATIONAL</span></td>
          </tr>
        </tbody>
      </table>
    </div>

    <div class="card">
      <h3 style="margin-top: 0;">📋 Per-Endpoint Performance Breakdown</h3>
      <table>
        <thead>
          <tr>
            <th>Endpoint / Operation</th>
            <th>Requests</th>
            <th>Req/sec</th>
            <th>Avg (ms)</th>
            <th>p(50) (ms)</th>
            <th>p(90) (ms)</th>
            <th>p(95) (ms)</th>
            <th>p(99) (ms)</th>
            <th>Max (ms)</th>
            <th>SLA Status</th>
          </tr>
        </thead>
        <tbody>
          ${endpoints
            .map(
              (e) => `
            <tr>
              <td><code>${e.name}</code></td>
              <td>${e.count.toLocaleString()}</td>
              <td>${e.rps}</td>
              <td>${e.avg} ms</td>
              <td>${e.p50} ms</td>
              <td>${e.p90} ms</td>
              <td>${e.p95} ms</td>
              <td>${e.p99} ms</td>
              <td>${e.max} ms</td>
              <td><span class="badge ${e.isPass ? 'badge-pass' : 'badge-fail'}">${e.isPass ? 'PASSED' : 'FAILED'}</span></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  </div>
</body>
</html>`;

  return {
    stdout: textSummary,
    [`reports/${reportPrefix}-report.html`]: htmlReport,
    [`reports/${reportPrefix}-report.md`]: mdSummary,
    [`reports/${reportPrefix}-summary.json`]: JSON.stringify(data, null, 2),
  };
}
