// ================================================================
//  server/benchmarks/evaluator.js
//  Empirical Evaluation Runner: MAE, Spearman Correlation, Latency
// ================================================================

const fs = require('fs');
const path = require('path');
const { scoreJob } = require('../agents/aiService');

function calculateRank(arr) {
  const sorted = arr.map((val, idx) => ({ val, idx })).sort((a, b) => b.val - a.val);
  const ranks = new Array(arr.length);
  sorted.forEach((item, rank) => {
    ranks[item.idx] = rank + 1;
  });
  return ranks;
}

function calculateSpearman(actual, predicted) {
  const n = actual.length;
  if (n <= 1) return 1.0;

  const actualRanks = calculateRank(actual);
  const predRanks = calculateRank(predicted);

  let dSquaredSum = 0;
  for (let i = 0; i < n; i++) {
    const diff = actualRanks[i] - predRanks[i];
    dSquaredSum += diff * diff;
  }

  const rho = 1 - (6 * dSquaredSum) / (n * (n * n - 1));
  return parseFloat(rho.toFixed(4));
}

function calculatePercentile(numbers, p) {
  if (numbers.length === 0) return 0;
  const sorted = [...numbers].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, index)];
}

async function runBenchmark(datasetPath = path.join(__dirname, 'golden_dataset.json')) {
  console.log('========================================================================');
  console.log('  🔬 LinkedAI Empirical Evaluation & Research Benchmarking Harness');
  console.log('========================================================================\n');

  if (!fs.existsSync(datasetPath)) {
    console.error(`Dataset not found at ${datasetPath}`);
    return;
  }

  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));
  const candidateMap = new Map(dataset.candidate_profiles.map(c => [c.id, c]));
  const pairs = dataset.benchmark_pairs;

  console.log(`Loaded ${pairs.length} annotated benchmark pairs across ${dataset.candidate_profiles.length} candidate profiles.\n`);

  const results = [];
  const latencies = [];
  let schemaViolations = 0;

  for (const pair of pairs) {
    const candidate = candidateMap.get(pair.candidate_id);
    const start = Date.now();

    try {
      const prediction = await scoreJob(
        pair.job.title,
        pair.job.company,
        pair.job.description,
        candidate.headline,
        candidate
      );
      const elapsed = Date.now() - start;
      latencies.push(elapsed);

      // Verify schema completeness
      const hasValidScore = typeof prediction.score === 'number' && prediction.score >= 0 && prediction.score <= 100;
      const hasBreakdown = prediction.breakdown && typeof prediction.breakdown.skills === 'number';
      if (!hasValidScore || !hasBreakdown) {
        schemaViolations++;
      }

      results.push({
        id: pair.id,
        role: pair.job.title,
        candidate: candidate.headline,
        groundTruth: pair.ground_truth.score,
        predicted: prediction.score,
        breakdown: prediction.breakdown,
        error: Math.abs(pair.ground_truth.score - prediction.score),
        latencyMs: elapsed,
      });
    } catch (err) {
      schemaViolations++;
      console.warn(`Error evaluating pair ${pair.id}:`, err.message);
    }
  }

  // Statistical aggregations
  const groundTruthScores = results.map(r => r.groundTruth);
  const predictedScores = results.map(r => r.predicted);
  const totalError = results.reduce((acc, r) => acc + r.error, 0);
  const mae = parseFloat((totalError / results.length).toFixed(2));
  const spearmanRho = calculateSpearman(groundTruthScores, predictedScores);

  const p50 = calculatePercentile(latencies, 50);
  const p90 = calculatePercentile(latencies, 90);
  const p95 = calculatePercentile(latencies, 95);

  // Print Evaluation Results Table
  console.log('| Pair ID | Role | Candidate | Ground Truth | Predicted | Error | Latency |');
  console.log('| :--- | :--- | :--- | :---: | :---: | :---: | :---: |');
  for (const r of results) {
    console.log(`| ${r.id} | ${r.role.slice(0, 24)} | ${r.candidate.slice(0, 20)} | ${r.groundTruth}% | ${r.predicted}% | ${r.error}% | ${r.latencyMs}ms |`);
  }

  console.log('\n========================================================================');
  console.log('  📊 SUMMARY METRICS & BENCHMARK SCORECARD');
  console.log('========================================================================');
  console.log(`  • Evaluated Samples (N):          ${results.length}`);
  console.log(`  • Mean Absolute Error (MAE):      ${mae}%`);
  console.log(`  • Spearman Rank Correlation (ρ):  ${spearmanRho}  (Ideal: 1.0)`);
  console.log(`  • Schema Violation Rate:          ${((schemaViolations / pairs.length) * 100).toFixed(1)}%`);
  console.log(`  • Latency Distribution:`);
  console.log(`      - p50 (Median):               ${p50} ms`);
  console.log(`      - p90:                        ${p90} ms`);
  console.log(`      - p95:                        ${p95} ms`);
  console.log('========================================================================\n');

  return {
    sampleCount: results.length,
    mae,
    spearmanRho,
    schemaViolationRate: schemaViolations / pairs.length,
    latency: { p50, p90, p95 },
  };
}

if (require.main === module) {
  runBenchmark().catch(console.error);
}

module.exports = {
  runBenchmark,
  calculateSpearman,
  calculateRank,
};

