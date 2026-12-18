import { run } from 'node:test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  ROOT,
  dbGuard,
  startServer,
  httpRequest,
  launchBrowser
} from './_harness.mjs';

const E2E_DIR = import.meta.dirname;

function emptyBucket() {
  return { total: 0, passed: 0, failed: 0, skipped: 0 };
}

export function parseCliArgs(argv = process.argv.slice(2)) {
  const opts = {
    tiers: new Set(),
    features: new Set(),
    json: false,
    jsonOut: null,
    bail: false,
    preflightOnly: false,
    help: false
  };

  let includeTier5 = false;
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg.startsWith('--json-out=')) {
      opts.jsonOut = arg.slice('--json-out='.length).trim() || null;
    } else if (arg === '--bail') {
      opts.bail = true;
    } else if (arg === '--preflight-only') {
      opts.preflightOnly = true;
    } else if (arg === '--include-tier5') {
      includeTier5 = true;
    } else if (arg.startsWith('--tier=')) {
      const vals = arg.slice('--tier='.length).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      for (const v of vals) {
        if (v === 'all') {
          ['1', '2', '3', '4'].forEach(t => opts.tiers.add(t));
        } else if (v === 'all5') {
          ['1', '2', '3', '4', '5'].forEach(t => opts.tiers.add(t));
        } else if (['1', '2', '3', '4', '5'].includes(v)) {
          opts.tiers.add(v);
        } else {
          throw new Error(`Invalid --tier value: "${v}" (expected 1|2|3|4|5|all|all5)`);
        }
      }
    } else if (arg.startsWith('--feature=')) {
      const vals = arg.slice('--feature='.length).split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
      for (const v of vals) {
        if (!/^F([1-9]|1[0-7])$/.test(v)) {
          throw new Error(`Invalid --feature value: "${v}" (expected F1..F17)`);
        }
        opts.features.add(v);
      }
    } else {
      throw new Error(`Unknown CLI flag: "${arg}"`);
    }
  }

  if (opts.tiers.size === 0) {
    ['1', '2', '3', '4'].forEach(t => opts.tiers.add(t));
  }
  if (includeTier5) {
    opts.tiers.add('5');
  }

  return opts;
}

export function extractFeatureTags(testName) {
  const tags = new Set();
  const str = String(testName || '');
  const re =
    /(?:^|[\[(,\s]|(?<=(?:^|[\[(,\-\s])(?:T[1-5]|F(?:1[0-7]|[1-9]))-))(F(?:1[0-7]|[1-9]))(?=$|[\]),:\-\s])/gi;
  let m;
  while ((m = re.exec(str)) !== null) {
    tags.add(m[1].toUpperCase());
  }
  return [...tags];
}

export function discoverTierFiles(selectedTiers) {
  if (!fs.existsSync(E2E_DIR)) return [];
  const entries = fs.readdirSync(E2E_DIR, { withFileTypes: true });
  const matched = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const m = /^tier([1-5])-.*\.e2e\.mjs$/i.exec(entry.name);
    if (!m) continue;
    const tier = m[1];
    if (selectedTiers.has(tier)) {
      matched.push({
        tier,
        name: entry.name,
        filePath: path.join(E2E_DIR, entry.name)
      });
    }
  }

  matched.sort((a, b) => {
    if (a.tier !== b.tier) return Number(a.tier) - Number(b.tier);
    return a.name.localeCompare(b.name);
  });

  return matched;
}

function checkNodeSyntax(relOrAbsPath) {
  const fullPath = path.isAbsolute(relOrAbsPath) ? relOrAbsPath : path.join(ROOT, relOrAbsPath);
  execFileSync(process.execPath, ['--check', fullPath], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe']
  });
}

export async function runPreflight(tierFiles = []) {
  const preflight = {
    status: 'ok',
    node: process.version,
    syntaxChecked: [],
    serverBoot: { ok: false, port: null, catalogStatus: null },
    browser: { available: false, binary: null, version: null, evalOk: false, reason: null },
    dbRestored: false,
    dbBeforeSha256: null,
    dbAfterSha256: null,
    error: null
  };

  let srv = null;
  let browser = null;

  try {
    const filesToCheck = [
      'server.js',
      'db.js',
      path.join('test', 'e2e', '_harness.mjs'),
      path.join('test', 'e2e', '_fixtures.mjs'),
      path.join('test', 'e2e', 'run-e2e.mjs'),
      ...tierFiles.map(f => path.relative(ROOT, f.filePath))
    ];

    for (const f of filesToCheck) {
      checkNodeSyntax(f);
      preflight.syntaxChecked.push(f);
    }

    const snap = dbGuard.snapshot();
    preflight.dbBeforeSha256 = snap.originalSha256;

    srv = await startServer({ nodeEnv: 'test', demoSeed: '1' });
    const probe = await httpRequest(srv.baseUrl, 'GET', '/api/catalog?limit=1');
    preflight.serverBoot = {
      ok: probe.status === 200,
      port: srv.port,
      catalogStatus: probe.status
    };
    if (probe.status !== 200) {
      throw new Error(`Preflight catalog probe returned ${probe.status}, expected 200`);
    }

    await srv.stop();
    srv = null;

    browser = await launchBrowser();
    if (browser.available) {
      const bin = browser.binary;
      const ver = browser.version;
      const dir = browser.userDataDir;
      const page = await browser.newPage();
      const evalRes = await page.evalJs(() => 1 + 1);
      await page.close();
      await browser.close();
      browser = null;

      if (evalRes !== 2) {
        throw new Error(`Preflight CDP evalJs returned ${evalRes}, expected 2`);
      }
      if (fs.existsSync(dir)) {
        throw new Error(`Preflight CDP temp directory remained on disk: ${dir}`);
      }

      preflight.browser = {
        available: true,
        binary: bin,
        version: ver,
        evalOk: true,
        reason: null
      };
    } else {
      preflight.browser = {
        available: false,
        binary: null,
        version: null,
        evalOk: false,
        reason: browser.reason
      };
      browser = null;
    }
  } catch (err) {
    preflight.status = 'error';
    preflight.error = err?.message || String(err);
  } finally {
    if (browser) {
      try {
        await browser.close();
      } catch (_) {}
    }
    if (srv) {
      try {
        await srv.stop();
      } catch (_) {}
    }
    try {
      const check = await dbGuard.restore();
      preflight.dbAfterSha256 = check.currentSha256;
      preflight.dbRestored = check.matches;
      if (!check.matches && preflight.status === 'ok') {
        preflight.status = 'error';
        preflight.error = `DbGuard restore mismatch: before=${check.originalSha256} after=${check.currentSha256}`;
      }
    } catch (restoreErr) {
      preflight.status = 'error';
      preflight.dbRestored = false;
      preflight.error = preflight.error || restoreErr.message;
    }
  }

  return preflight;
}

function formatFailureError(errObj) {
  return errObj?.cause?.message || errObj?.message || String(errObj || 'Test failed');
}

export async function runSuites(tierFiles, cliOpts) {
  const totals = emptyBucket();
  const tiers = {
    '1': emptyBucket(),
    '2': emptyBucket(),
    '3': emptyBucket(),
    '4': emptyBucket(),
    ...(cliOpts?.tiers?.has('5') ? { '5': emptyBucket() } : {})
  };
  const features = {};
  const failures = [];
  let runtimeCrash = null;

  const featurePatterns = [...cliOpts.features].map(
    f =>
      new RegExp(
        `^\\s*\\[(?:${f}-T\\d+|T[3-5]-[^\\]]+\\]\\s*\\([^)]*\\b${f}\\b)`,
        'i'
      )
  );

  dbGuard.snapshot();

  try {
    let bailed = false;

    for (const tf of tierFiles) {
      if (bailed) break;
      const ac = new AbortController();
      const stream = run({
        files: [tf.filePath],
        isolation: 'process',
        testNamePatterns: featurePatterns.length ? featurePatterns : undefined,
        signal: ac.signal
      });

      try {
        for await (const ev of stream) {
          if (ev.type === 'test:pass' || ev.type === 'test:fail' || ev.type === 'test:skip') {
            const data = ev.data || {};
            const errObj = data.details?.error;
            if (data.details?.type === 'suite') {
              if (ev.type === 'test:fail' && errObj?.failureType !== 'subtestsFailed') {
                const errMsg = formatFailureError(errObj);
                const cause = errObj?.cause || errObj;
                if (
                  cause &&
                  (cause.code === 'ERR_MODULE_NOT_FOUND' ||
                    cause.name === 'SyntaxError' ||
                    (cause.name === 'ReferenceError' && !data.name))
                ) {
                  runtimeCrash = errMsg;
                }
                totals.total++;
                totals.failed++;
                tiers[tf.tier].total++;
                tiers[tf.tier].failed++;
                failures.push({
                  tier: tf.tier,
                  file: tf.name,
                  name: `[Suite Hook] ${data.name}`,
                  error: errMsg
                });
                if (cliOpts.bail) {
                  bailed = true;
                  ac.abort();
                  break;
                }
              }
              continue;
            }

            const isFileWrapper =
              data.nesting === 0 &&
              data.details?.type === 'test' &&
              path.resolve(String(data.name || '')) === path.resolve(tf.filePath);
            if (isFileWrapper) {
              if (ev.type === 'test:fail' && errObj?.failureType !== 'subtestsFailed') {
                const errMsg = formatFailureError(errObj);
                runtimeCrash = runtimeCrash || `[File Crash] ${tf.name}: ${errMsg}`;
                totals.total++;
                totals.failed++;
                tiers[tf.tier].total++;
                tiers[tf.tier].failed++;
                failures.push({
                  tier: tf.tier,
                  file: tf.name,
                  name: `[File Crash] ${tf.name}`,
                  error: errMsg
                });
                if (cliOpts.bail) {
                  bailed = true;
                  ac.abort();
                  break;
                }
              }
              continue;
            }

            const isSkip = ev.type === 'test:skip' || Boolean(data.skip) || Boolean(data.todo);
            const isFail = ev.type === 'test:fail' && !isSkip;

            // Detect top-level file/hook crash vs assertion failure
            if (isFail) {
              const cause = errObj?.cause || errObj;
              const isRuntimeModuleError =
                cause &&
                (cause.code === 'ERR_MODULE_NOT_FOUND' ||
                  cause.name === 'SyntaxError' ||
                  cause.name === 'ReferenceError' && !data.name);
              if (isRuntimeModuleError) {
                runtimeCrash = cause.message || String(cause);
              }
            }

            totals.total++;
            tiers[tf.tier].total++;

            if (isSkip) {
              totals.skipped++;
              tiers[tf.tier].skipped++;
            } else if (isFail) {
              totals.failed++;
              tiers[tf.tier].failed++;
              failures.push({
                tier: tf.tier,
                file: tf.name,
                name: data.name,
                error: formatFailureError(errObj)
              });
            } else {
              totals.passed++;
              tiers[tf.tier].passed++;
            }

            const fTags = extractFeatureTags(data.name);
            for (const fTag of fTags) {
              if (!features[fTag]) features[fTag] = emptyBucket();
              features[fTag].total++;
              if (isSkip) features[fTag].skipped++;
              else if (isFail) features[fTag].failed++;
              else features[fTag].passed++;
            }

            if (isFail && cliOpts.bail) {
              bailed = true;
              ac.abort();
              break;
            }
          }
        }
      } catch (streamErr) {
        if (!(bailed && streamErr?.name === 'AbortError')) {
          runtimeCrash = streamErr?.message || String(streamErr);
          break;
        }
      }
    }
  } finally {
    await dbGuard.restore();
  }

  return { totals, tiers, features, failures, runtimeCrash };
}

function printHelp() {
  console.log(`Nefertum E2E Test Runner
Usage: node test/e2e/run-e2e.mjs [options]

Options:
  --tier=1|2|3|4|5|all|all5  Select tier(s) to execute (default: all = Tiers 1..4)
  --include-tier5           Include Tier 5 adversarial suite alongside selected tiers
  --feature=F1,F2,...     Filter tests by feature tag (F1..F17)
  --preflight-only        Run Phase A harness preflight only (no suite execution)
  --json                  Emit structured JSON summary to stdout
  --json-out=<path>       Write JSON summary to file
  --bail                  Stop on first failure
  -h, --help              Show this help message
`);
}

function buildSummary(preflight, suiteResult, cliOpts) {
  const sortedFeatures = {};
  Object.keys(suiteResult.features)
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
    .forEach(k => {
      sortedFeatures[k] = suiteResult.features[k];
    });

  return {
    harness: {
      status: preflight.status === 'ok' && !suiteResult.runtimeCrash ? 'ok' : 'error',
      node: preflight.node,
      browser: preflight.browser.available
        ? `${preflight.browser.version}`
        : `skipped:${preflight.browser.reason}`,
      browserDetails: preflight.browser,
      serverBoot: preflight.serverBoot,
      dbRestored: preflight.dbRestored,
      dbBeforeSha256: preflight.dbBeforeSha256,
      dbAfterSha256: preflight.dbAfterSha256,
      error: preflight.error || suiteResult.runtimeCrash || null
    },
    mode: cliOpts.preflightOnly ? 'preflight-only' : 'full',
    totals: suiteResult.totals,
    tiers: suiteResult.tiers,
    features: sortedFeatures,
    failures: suiteResult.failures
  };
}

function formatHumanSummary(summary, tierFiles) {
  const lines = [];
  lines.push('=== Nefertum E2E Runner ===');
  lines.push(
    `Harness: ${summary.harness.status} | Node: ${summary.harness.node} | Browser: ${summary.harness.browser} | DB Restored: ${summary.harness.dbRestored}`
  );
  if (summary.harness.dbBeforeSha256 || summary.harness.dbAfterSha256) {
    lines.push(
      `DB SHA-256: before=${summary.harness.dbBeforeSha256 ?? 'absent'} after=${summary.harness.dbAfterSha256 ?? 'absent'}`
    );
  }
  if (summary.harness.error) {
    lines.push(`HARNESS_ERROR: ${summary.harness.error}`);
  }
  if (summary.mode !== 'preflight-only') {
    lines.push(`Files executed: ${tierFiles.length}`);
    lines.push(
      `Totals: total=${summary.totals.total} passed=${summary.totals.passed} failed=${summary.totals.failed} skipped=${summary.totals.skipped}`
    );
    for (const t of ['1', '2', '3', '4', '5']) {
      const b = summary.tiers[t];
      if (b && b.total > 0) {
        lines.push(`  Tier ${t}: total=${b.total} passed=${b.passed} failed=${b.failed} skipped=${b.skipped}`);
      }
    }
    const fKeys = Object.keys(summary.features);
    if (fKeys.length > 0) {
      lines.push('Features:');
      for (const fk of fKeys) {
        const fb = summary.features[fk];
        lines.push(`  ${fk}: total=${fb.total} passed=${fb.passed} failed=${fb.failed} skipped=${fb.skipped}`);
      }
    }
    if (summary.failures.length > 0) {
      lines.push('Failures:');
      for (const fl of summary.failures) {
        lines.push(`  [Tier ${fl.tier}] ${fl.name}: ${fl.error}`);
      }
    }
  }
  lines.push(`E2E_SUMMARY_JSON=${JSON.stringify(summary)}`);
  return lines.join('\n');
}

async function main() {
  let cliOpts;
  try {
    cliOpts = parseCliArgs();
  } catch (err) {
    console.error(`HARNESS_ERROR: ${err.message}`);
    process.exitCode = 2;
    return;
  }

  if (cliOpts.help) {
    printHelp();
    process.exitCode = 0;
    return;
  }

  const tierFiles = cliOpts.preflightOnly ? [] : discoverTierFiles(cliOpts.tiers);
  const preflight = await runPreflight(tierFiles);

  if (preflight.status !== 'ok') {
    const emptySuite = {
      totals: emptyBucket(),
      tiers: {
        '1': emptyBucket(),
        '2': emptyBucket(),
        '3': emptyBucket(),
        '4': emptyBucket(),
        ...(cliOpts.tiers.has('5') ? { '5': emptyBucket() } : {})
      },
      features: {},
      failures: [],
      runtimeCrash: null
    };
    const summary = buildSummary(preflight, emptySuite, cliOpts);
    if (cliOpts.jsonOut) {
      fs.writeFileSync(cliOpts.jsonOut, JSON.stringify(summary, null, 2));
    }
    if (cliOpts.json) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      console.error(formatHumanSummary(summary, tierFiles));
    }
    process.exitCode = 2;
    return;
  }

  let suiteResult = {
    totals: emptyBucket(),
    tiers: {
      '1': emptyBucket(),
      '2': emptyBucket(),
      '3': emptyBucket(),
      '4': emptyBucket(),
      ...(cliOpts.tiers.has('5') ? { '5': emptyBucket() } : {})
    },
    features: {},
    failures: [],
    runtimeCrash: null
  };

  if (!cliOpts.preflightOnly && tierFiles.length > 0) {
    suiteResult = await runSuites(tierFiles, cliOpts);
    const dbCheck = dbGuard.verifyMatchesSnapshot();
    preflight.dbAfterSha256 = dbCheck.currentSha256;
    preflight.dbRestored = dbCheck.matches;
    if (!dbCheck.matches) {
      suiteResult.runtimeCrash =
        suiteResult.runtimeCrash ||
        `DbGuard post-suite mismatch: before=${dbCheck.originalSha256} after=${dbCheck.currentSha256}`;
    }
  }

  const summary = buildSummary(preflight, suiteResult, cliOpts);
  if (cliOpts.jsonOut) {
    fs.writeFileSync(cliOpts.jsonOut, JSON.stringify(summary, null, 2));
  }
  if (cliOpts.json) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log(formatHumanSummary(summary, tierFiles));
  }

  if (summary.harness.status !== 'ok') {
    process.exitCode = 2;
  } else if (summary.totals.failed > 0) {
    process.exitCode = 1;
  } else {
    process.exitCode = 0;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename);
if (isMain) {
  main().catch(err => {
    console.error(`HARNESS_ERROR: ${err?.stack || err}`);
    process.exitCode = 2;
  });
}
