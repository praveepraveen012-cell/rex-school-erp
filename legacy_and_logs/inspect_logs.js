const fs = require('fs');
const readline = require('readline');

async function main() {
  const rl = readline.createInterface({
    input: fs.createReadStream('C:/Users/prave/.gemini/antigravity-ide/brain/d5776fda-5ec7-4a78-8174-65cc7e78db1e/.system_generated/logs/transcript_full.jsonl')
  });

  let lastBrowserStep = null;
  for await (const line of rl) {
    if (line.includes('"type":"BROWSER_SUBAGENT"')) {
      lastBrowserStep = line;
    }
  }

  if (lastBrowserStep) {
    const obj = JSON.parse(lastBrowserStep);
    const text = obj.content || '';
    const idx = text.indexOf('Step 104');
    if (idx !== -1) {
      console.log('--- STEP 104 LOGS ---');
      console.log(text.substring(idx, idx + 1500));
    }
    const idx2 = text.indexOf('Step 152');
    if (idx2 !== -1) {
      console.log('--- STEP 152 LOGS ---');
      console.log(text.substring(idx2, idx2 + 1500));
    }
  }
}

main().catch(console.error);
