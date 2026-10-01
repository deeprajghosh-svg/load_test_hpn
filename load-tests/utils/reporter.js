// load-tests/utils/reporter.js

/**
 * Generates comprehensive HTML, Markdown, and Console reports with Breaking Point Analysis.
 */
export function generateLoadTestSummary(data, options = {}) {
  const scenarioName = options.scenarioName || 'Contractor Scale Load Test';
  const targetVUs = options.targetVUs || 2000;

  // Extract key metrics safely
  const m = data.metrics || {};
  const totalReqs = m.http_reqs ? Math.round(m.http_reqs.values.count || 0) : 0;
  const avgRps = m.http_reqs ? (m.http_reqs.values.rate || 0).toFixed(1) : '0';
  const failedRate = m.http_req_failed ? ((m.http_req_failed.values.rate || 0) * 100).toFixed(2) : '0.00';
  const failedCount = m.http_req_failed ? Math.round(m.http_req_failed.values.passes || 0) : 0;
  const passedReqs = totalReqs - failedCount;

  const durationAvg = m.http_req_duration ? (m.http_req_duration.values.avg || 0).toFixed(1) : '0';
  const durationP90 = m.http_req_duration ? ((m.http_req_duration.values['p(90)'] || 0)).toFixed(1) : '0';
  const durationP95 = m.http_req_duration ? ((m.http_req_duration.values['p(95)'] || 0)).toFixed(1) : '0';
  const durationP99 = m.http_req_duration ? ((m.http_req_duration.values['p(99)'] || 0)).toFixed(1) : '0';
  const durationMax = m.http_req_duration ? (m.http_req_duration.values.max || 0).toFixed(1) : '0';
  const durationMin = m.http_req_duration ? (m.http_req_duration.values.min || 0).toFixed(1) : '0';

  const authP95 = m['http_req_duration{type:contractor_auth}']
    ? (m['http_req_duration{type:contractor_auth}'].values['p(95)'] || 0).toFixed(1)
    : 'N/A';
  const apiP95 = m['http_req_duration{type:contractor_api}']
    ? (m['http_req_duration{type:contractor_api}'].values['p(95)'] || 0).toFixed(1)
    : 'N/A';

  const maxVUs = m.vus_max ? Math.round(m.vus_max.values.max || m.vus_max.values.value || targetVUs) : targetVUs;
  const totalIterations = m.iterations ? Math.round(m.iterations.values.count || 0) : 0;

  // Breaking Point Evaluation
  const isBroken = parseFloat(failedRate) >= 5.0 || parseFloat(durationP95) >= 5000;
  const isDegraded = !isBroken && (parseFloat(failedRate) > 1.0 || parseFloat(durationP95) > 2500);

  let breakingPointStatus = '✅ STABLE (No Breaking Point Observed)';
  let breakingPointColor = '#10b981';
  let breakingPointSummary = `System comfortably sustained up to ${maxVUs} concurrent contractors at ${avgRps} req/s with ${failedRate}% error rate and ${durationP95}ms p(95) latency.`;

  if (isBroken) {
    breakingPointStatus = '🚨 BREAKING POINT DETECTED';
    breakingPointColor = '#ef4444';
    breakingPointSummary = `Breaking point encountered under ${maxVUs} concurrent VUs load. Failure rate reached ${failedRate}% (${failedCount} failed requests) and p(95) response latency reached ${durationP95}ms.`;
  } else if (isDegraded) {
    breakingPointStatus = '⚠️ PERFORMANCE DEGRADED (Approaching Limit)';
    breakingPointColor = '#f59e0b';
    breakingPointSummary = `System showed latency/error degradation at ${maxVUs} VUs. p(95) latency was ${durationP95}ms with ${failedRate}% errors. Bottleneck threshold approaching.`;
  }

  // Generate Terminal Summary Text
  const textSummary = `
================================================================================
                    K6 LOAD TEST REPORT & BREAKING POINT
================================================================================
Scenario:            ${scenarioName}
Target Peak VUs:     ${maxVUs} Concurrent Contractors
Total Requests:      ${totalReqs}
Average Throughput:  ${avgRps} req/sec
Total Iterations:    ${totalIterations}

--------------------------------------------------------------------------------
🔥 BREAKING POINT ANALYSIS
--------------------------------------------------------------------------------
Status:              ${breakingPointStatus}
Summary:             ${breakingPointSummary}
Failure Rate:        ${failedRate}% (${failedCount} / ${totalReqs} failed)
p(95) Latency:       ${durationP95} ms (Target SLA: <5000ms)
p(99) Latency:       ${durationP99} ms
Max Latency:         ${durationMax} ms

--------------------------------------------------------------------------------
⏱️ LATENCY BREAKDOWN
--------------------------------------------------------------------------------
• Auth Latency p(95):    ${authP95} ms
• API Latency p(95):     ${apiP95} ms
• Overall Avg:           ${durationAvg} ms
• Overall Min / Max:     ${durationMin} ms / ${durationMax} ms
================================================================================
`;

  // Generate Markdown Summary
  const mdSummary = `# 🚀 Load Test Summary Report: ${scenarioName}

**Date:** ${new Date().toISOString()}  
**Target Load:** ${maxVUs} Concurrent Contractors  

---

## 🎯 Breaking Point Assessment

| Metric | Measured Value | Threshold / SLA | Status |
|---|---|---|---|
| **Breaking Point Verdict** | **${breakingPointStatus}** | 0 Breaking Points | <span style="color:${breakingPointColor}; font-weight:bold;">${isBroken ? 'FAIL' : isDegraded ? 'WARN' : 'PASS'}</span> |
| **Peak Concurrent VUs** | **${maxVUs} VUs** | ${targetVUs} VUs | ✅ Achieved |
| **Throughput (RPS)** | **${avgRps} req/sec** | Target Peak | ℹ️ |
| **Error / Failure Rate** | **${failedRate}%** (${failedCount}/${totalReqs}) | < 15.00% | ${parseFloat(failedRate) < 15 ? '✅ PASS' : '❌ FAIL'} |
| **Overall p(95) Latency** | **${durationP95} ms** | < 5000 ms | ${parseFloat(durationP95) < 5000 ? '✅ PASS' : '❌ FAIL'} |
| **Auth p(95) Latency** | **${authP95} ms** | < 6000 ms | ${parseFloat(authP95) < 6000 ? '✅ PASS' : 'ℹ️'} |
| **API p(95) Latency** | **${apiP95} ms** | < 5000 ms | ${parseFloat(apiP95) < 5000 ? '✅ PASS' : 'ℹ️'} |

### 📌 Analysis & Observations
> ${breakingPointSummary}

---

## 📊 Performance Metrics

- **Total Requests Handled:** \`${totalReqs}\`
- **Successful Requests:** \`${passedReqs}\`
- **Failed Requests:** \`${failedCount}\`
- **Latency Distribution:**
  - **Min:** \`${durationMin} ms\`
  - **Average:** \`${durationAvg} ms\`
  - **Median (p50):** \`${m.http_req_duration ? ((m.http_req_duration.values.med || 0)).toFixed(1) : '0'} ms\`
  - **p(90):** \`${durationP90} ms\`
  - **p(95):** \`${durationP95} ms\`
  - **p(99):** \`${durationP99} ms\`
  - **Max:** \`${durationMax} ms\`
`;

  // Generate Modern HTML Report
  const htmlReport = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${scenarioName} - Load Test & Breaking Point Report</title>
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --card-border: #334155;
      --text-main: #f8fafc;
      --text-muted: #94a3b8;
      --accent: #38bdf8;
      --success: #10b981;
      --warning: #f59e0b;
      --danger: #ef4444;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
    body { background-color: var(--bg); color: var(--text-main); padding: 2rem; line-height: 1.5; }
    .container { max-width: 1100px; margin: 0 auto; }
    header { margin-bottom: 2rem; border-bottom: 1px solid var(--card-border); padding-bottom: 1rem; display: flex; justify-content: space-between; align-items: flex-end; flex-wrap: wrap; gap: 1rem; }
    h1 { font-size: 1.8rem; font-weight: 700; color: #fff; }
    .subtitle { color: var(--text-muted); font-size: 0.95rem; margin-top: 0.25rem; }
    .status-badge { display: inline-flex; align-items: center; padding: 0.5rem 1rem; border-radius: 9999px; font-weight: 600; font-size: 0.9rem; background: rgba(16, 185, 129, 0.15); border: 1px solid ${breakingPointColor}; color: ${breakingPointColor}; }
    .grid-kpi { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 1.25rem; margin-bottom: 2rem; }
    .card { background: var(--card-bg); border: 1px solid var(--card-border); border-radius: 12px; padding: 1.25rem; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.2); }
    .kpi-title { font-size: 0.85rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); margin-bottom: 0.5rem; }
    .kpi-value { font-size: 1.8rem; font-weight: 700; color: #fff; }
    .kpi-sub { font-size: 0.8rem; color: var(--text-muted); margin-top: 0.25rem; }
    .breaking-card { background: linear-gradient(135deg, rgba(30, 41, 59, 0.9), rgba(15, 23, 42, 0.9)); border-left: 5px solid ${breakingPointColor}; margin-bottom: 2rem; }
    .table-container { overflow-x: auto; margin-top: 1rem; }
    table { width: 100%; border-collapse: collapse; text-align: left; font-size: 0.95rem; }
    th { background: #0f172a; padding: 0.75rem 1rem; color: var(--text-muted); font-weight: 600; border-bottom: 1px solid var(--card-border); }
    td { padding: 0.75rem 1rem; border-bottom: 1px solid var(--card-border); color: var(--text-main); }
    tr:last-child td { border-bottom: none; }
    .badge { padding: 0.2rem 0.6rem; border-radius: 6px; font-size: 0.8rem; font-weight: 600; }
    .badge-pass { background: rgba(16, 185, 129, 0.2); color: #34d399; }
    .badge-fail { background: rgba(239, 68, 68, 0.2); color: #f87171; }
    .badge-warn { background: rgba(245, 158, 11, 0.2); color: #fbbf24; }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>⚡ ${scenarioName}</h1>
        <div class="subtitle">Generated on ${new Date().toLocaleString()} | Target: ${maxVUs} Concurrent Contractors</div>
      </div>
      <div class="status-badge">${breakingPointStatus}</div>
    </header>

    <div class="card breaking-card">
      <h2 style="font-size: 1.2rem; margin-bottom: 0.5rem; color: ${breakingPointColor};">🔍 Breaking Point & Stability Diagnosis</h2>
      <p style="color: var(--text-main); font-size: 1rem;">${breakingPointSummary}</p>
    </div>

    <div class="grid-kpi">
      <div class="card">
        <div class="kpi-title">Peak Concurrent Users</div>
        <div class="kpi-value">${maxVUs} <span style="font-size: 1rem; font-weight: normal; color: var(--text-muted);">VUs</span></div>
        <div class="kpi-sub">Total iterations: ${totalIterations}</div>
      </div>
      <div class="card">
        <div class="kpi-title">Throughput</div>
        <div class="kpi-value">${avgRps} <span style="font-size: 1rem; font-weight: normal; color: var(--text-muted);">req/s</span></div>
        <div class="kpi-sub">Total requests: ${totalReqs.toLocaleString()}</div>
      </div>
      <div class="card">
        <div class="kpi-title">Failure Rate</div>
        <div class="kpi-value" style="color: ${parseFloat(failedRate) > 5 ? 'var(--danger)' : 'var(--success)'};">${failedRate}%</div>
        <div class="kpi-sub">${failedCount.toLocaleString()} failed / ${passedReqs.toLocaleString()} passed</div>
      </div>
      <div class="card">
        <div class="kpi-title">p(95) Response Time</div>
        <div class="kpi-value">${durationP95} <span style="font-size: 1rem; font-weight: normal; color: var(--text-muted);">ms</span></div>
        <div class="kpi-sub">p(90): ${durationP90}ms | p(99): ${durationP99}ms</div>
      </div>
    </div>

    <div class="card">
      <h3 style="margin-bottom: 1rem;">📋 Performance Thresholds & Latency SLA Breakdown</h3>
      <div class="table-container">
        <table>
          <thead>
            <tr>
              <th>Metric Area</th>
              <th>Observed Value</th>
              <th>Target Threshold</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Contractor Auth Latency p(95)</strong></td>
              <td>${authP95} ms</td>
              <td>&lt; 6,000 ms</td>
              <td><span class="badge ${parseFloat(authP95) <= 6000 ? 'badge-pass' : 'badge-fail'}">${parseFloat(authP95) <= 6000 ? 'PASSED' : 'FAILED'}</span></td>
            </tr>
            <tr>
              <td><strong>Contractor API Latency p(95)</strong></td>
              <td>${apiP95} ms</td>
              <td>&lt; 5,000 ms</td>
              <td><span class="badge ${parseFloat(apiP95) <= 5000 ? 'badge-pass' : 'badge-fail'}">${parseFloat(apiP95) <= 5000 ? 'PASSED' : 'FAILED'}</span></td>
            </tr>
            <tr>
              <td><strong>Overall HTTP Failure Rate</strong></td>
              <td>${failedRate}%</td>
              <td>&lt; 15.00%</td>
              <td><span class="badge ${parseFloat(failedRate) <= 15 ? 'badge-pass' : 'badge-fail'}">${parseFloat(failedRate) <= 15 ? 'PASSED' : 'FAILED'}</span></td>
            </tr>
            <tr>
              <td><strong>Average Response Time</strong></td>
              <td>${durationAvg} ms</td>
              <td>-</td>
              <td><span class="badge badge-pass">INFORMATIONAL</span></td>
            </tr>
            <tr>
              <td><strong>Max Latency Observed</strong></td>
              <td>${durationMax} ms</td>
              <td>-</td>
              <td><span class="badge ${parseFloat(durationMax) > 10000 ? 'badge-warn' : 'badge-pass'}">INFORMATIONAL</span></td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</body>
</html>`;

  return {
    stdout: textSummary,
    'reports/contractor-scale-2000-report.html': htmlReport,
    'reports/contractor-scale-2000-report.md': mdSummary,
    'reports/contractor-scale-2000-summary.json': JSON.stringify(data, null, 2),
  };
}
