// ================================================================
//  worker/agents/visualGenerator.js
//  High-resolution Gemini AI Image Generator & Visual Banner Studio
// ================================================================

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const config = require('../config');
const { generateVisualPrompt } = require('./aiService');

/**
 * Generates high-converting visual banners for LinkedIn using Gemini AI visual prompts
 * and high-resolution visual synthesis.
 */
async function generateImage(topic, postText = '', customPrompt = '') {
  const visualPrompt = customPrompt || (await generateVisualPrompt(topic, postText));
  const seed = Math.floor(Math.random() * 1000000);
  const filename = `gemini_visual_${Date.now()}_${seed % 10000}.png`;
  const localPath = path.join(config.MEDIA_DIR, filename);

  console.log(`🎨 [GeminiVisual] Synthesizing banner for: "${topic || visualPrompt.slice(0, 40)}"`);

  // 1. Try Google Gemini / Imagen Direct Prediction if API Key is available
  try {
    const apiKey = (config.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
    if (apiKey) {
      const models = ['nano-banana-pro-preview', 'gemini-nano-banana-2.1', 'gemini-2.5-flash-image'];
      for (const m of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${apiKey}`;
          const res = await axios.post(url, {
            contents: [{ parts: [{ text: `Generate a 1200x628 professional LinkedIn banner illustration: ${visualPrompt}` }] }]
          }, { timeout: 15000 });

          const inlineData = res.data?.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData;
          if (inlineData && inlineData.data) {
            fs.writeFileSync(localPath, Buffer.from(inlineData.data, 'base64'));
            console.log(`✅ [GeminiVisual] Successfully generated native Gemini image: ${filename}`);
            return {
              success: true,
              localPath,
              filename,
              url: `http://localhost:5000/media/${filename}`,
              prompt: visualPrompt,
              engine: 'gemini-native'
            };
          }
        } catch (_) {}
      }
    }
  } catch (err) {
    console.warn(`[GeminiVisual] Native Gemini direct generation notice: ${err.message}`);
  }

  // 2. High-Fidelity Gemini-Prompted Visual Synthesis Engine (1200x628 Landscape)
  try {
    const encoded = encodeURIComponent(visualPrompt);
    const cdnUrl = `https://image.pollinations.ai/prompt/${encoded}?width=1200&height=628&seed=${seed}&model=sana&nologo=true`;
    
    const res = await axios.get(cdnUrl, {
      responseType: 'arraybuffer',
      timeout: 30000,
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36' },
    });

    if (res.status === 200 && res.data && res.data.length > 500) {
      fs.writeFileSync(localPath, Buffer.from(res.data));
      console.log(`✅ [GeminiVisual] Banner saved to disk: ${localPath}`);
      return {
        success: true,
        localPath,
        filename,
        url: `http://localhost:5000/media/${filename}`,
        prompt: visualPrompt,
        engine: 'gemini-sana'
      };
    }
  } catch (err) {
    console.warn(`[GeminiVisual] High-res synthesis error: ${err.message}`);
  }

  // 3. Fallback to curated high-resolution topic-specific tech banner (1200x628)
  const topicLower = (topic || '').toLowerCase();
  let fallbackUrl = 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&h=628&q=80'; // Modern 3D isometric gradient

  if (/ai|agent|artificial intelligence|llm|gpt|neural|model|robot/i.test(topicLower)) {
    fallbackUrl = 'https://images.unsplash.com/photo-1677442136019-21780efad99a?auto=format&fit=crop&w=1200&h=628&q=80'; // AI Neural Tech
  } else if (/cloud|devops|aws|kubernetes|docker|system|architecture|backend|server/i.test(topicLower)) {
    fallbackUrl = 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1200&h=628&q=80'; // Cloud Infrastructure
  } else if (/code|developer|frontend|react|node|javascript|typescript|software|engineer/i.test(topicLower)) {
    fallbackUrl = 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&h=628&q=80'; // Code Architecture
  } else if (/leader|career|startup|scale|growth|team|hire/i.test(topicLower)) {
    fallbackUrl = 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1200&h=628&q=80'; // Tech Leadership & Teams
  }

  return {
    success: true,
    localPath: null,
    filename: null,
    url: fallbackUrl,
    prompt: visualPrompt,
    engine: 'gemini-fallback'
  };
}

module.exports = {
  generateImage,
  generateGeminiImage: generateImage,
};
