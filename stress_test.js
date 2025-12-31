
import { performance } from 'perf_hooks';

const BASE_URL = 'http://localhost:3001';
const ITERATIONS = 200; // Number of operations to perform

async function getMemory() {
  try {
    const res = await fetch(`${BASE_URL}/api/debug/memory`);
    if (!res.ok) return { heapUsed: 0 };
    return await res.json();
  } catch (e) {
    return { heapUsed: 0 };
  }
}

async function runTest() {
  console.log('================================================');
  console.log('🔥 STARTING APPLICATION STRESS TEST 🔥');
  console.log('================================================');
  console.log(`Target: ${BASE_URL}`);
  console.log(`Load: ${ITERATIONS} sequential operations`);
  console.log('------------------------------------------------');

  // 1. Initial Memory Snapshot
  const startMem = await getMemory();
  const startHeap = (startMem.heapUsed / 1024 / 1024).toFixed(2);
  console.log(`📊 Initial Server Memory (Heap): ${startHeap} MB`);

  const startTime = performance.now();
  let successCount = 0;
  let errorCount = 0;

  // 2. The Hammer Loop
  console.log('\n🔨 Hammering server...');
  
  for (let i = 0; i < ITERATIONS; i++) {
    try {
      // Operation: Read DB, modify slightly, write back
      const readRes = await fetch(`${BASE_URL}/api/db`);
      const data = await readRes.json();
      
      // Simulate a sale
      if (!data.orders) data.orders = [];
      data.orders.push({
        id: `stress_test_${Date.now()}_${i}`,
        total: Math.floor(Math.random() * 5000),
        status: 'completed',
        date: new Date().toISOString(),
        items: [] // minimal item data to save bandwidth
      });

      // Write back
      const writeRes = await fetch(`${BASE_URL}/api/db`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      
      if (writeRes.ok) successCount++; else errorCount++;

      // Progress bar
      if (i > 0 && i % 20 === 0) {
        process.stdout.write('█');
      }

    } catch (e) {
      errorCount++;
      process.stdout.write('X');
    }
  }

  const endTime = performance.now();
  const durationSeconds = (endTime - startTime) / 1000;
  const tps = (ITERATIONS / durationSeconds).toFixed(2);

  // 3. Final Memory Snapshot
  const endMem = await getMemory();
  const endHeap = (endMem.heapUsed / 1024 / 1024).toFixed(2);
  const diff = (endMem.heapUsed - startMem.heapUsed) / 1024 / 1024;

  console.log('\n\n------------------------------------------------');
  console.log('✅ TEST COMPLETE');
  console.log('------------------------------------------------');
  console.log(`⏱️  Total Duration:   ${durationSeconds.toFixed(2)} seconds`);
  console.log(`⚡ Throughput (TPS): ${tps} transactions/sec`);
  console.log(`✅ Successful Ops:   ${successCount}`);
  console.log(`❌ Failed Ops:       ${errorCount}`);
  console.log('------------------------------------------------');
  console.log(`📊 Final Server Memory: ${endHeap} MB`);
  console.log(`🧠 Memory Delta:        ${diff > 0 ? '+' : ''}${diff.toFixed(2)} MB`);
  
  if (diff > 50) {
    console.log(`⚠️  WARNING: Significant memory increase detected! Possible leak.`);
  } else {
    console.log(`🟢 Memory usage appears stable.`);
  }
  console.log('================================================');
}

// Ensure server is reachable before starting
fetch(`${BASE_URL}/api/debug/memory`)
  .then(() => runTest())
  .catch(() => {
    console.error(`❌ Could not connect to ${BASE_URL}. Ensure 'npm run server' is running.`);
  });