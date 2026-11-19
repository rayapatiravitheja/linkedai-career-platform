// ================================================================
//  worker/agents/visualGenerator.js
//  High-resolution AI Image Generator (Flux / Pollinations AI)
// ================================================================

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { generateVisualPrompt } = require('./aiService');

async function generateImage(topic, postText = '', customPrompt = '') {
  const prompt = customPrompt || (await generateVisualPrompt(topic, postText));
  const seed = Math.floor(Math.random() * 1000000);
  const encoded = encodeURIComponent(prompt);
  const url = `https://image.pollinations.ai/prompt/${encoded}?width=1200&height=628&seed=${seed}&model=flux&nologo=true`;

  console.log(`🎨 [VisualGen] Generating Flux image: "${prompt.slice(0, 50)}..."`);
  const res = await axios.get(url, {
    responseType: 'arraybuffer',
    timeout: 35000,
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
  });

  const filename = `visual_${Date.now()}_${seed % 10000}.png`;
  const localPath = path.join(config.MEDIA_DIR, filename);
  fs.writeFileSync(localPath, Buffer.from(res.data));

  console.log(`✅ [VisualGen] Saved: ${localPath}`);
  return {
    success: true,
    localPath,
    filename,
    prompt,
  };
}

module.exports = {
  generateImage,
};

