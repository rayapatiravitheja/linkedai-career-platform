// ================================================================
//  worker/agents/publisher.js
//  LinkedIn Post & Media Publishing Engine (ProseMirror & Stealth)
// ================================================================

const fs = require('fs');
const path = require('path');
const config = require('../config');
const { getBrowserAndPage, delay } = require('./linkedinAuth');
const { savePost, logTaskEvent, logActivity } = require('../firebase/admin');
const { notifier } = require('../utils/notifier');

/**
 * Downloads a remote image URL to local disk for Playwright file upload
 */
async function downloadRemoteImage(url) {
  if (!url || typeof url !== 'string' || !url.startsWith('http')) return null;
  try {
    const uploadDir = config.UPLOADS_DIR || path.join(__dirname, '..', 'storage', 'uploads');
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    
    const ext = url.includes('.png') ? 'png' : 'jpg';
    const tempPath = path.join(uploadDir, `post_${Date.now()}.${ext}`);
    
    const response = await fetch(url);
    if (!response.ok) {
      console.warn(`[Publisher] Could not download image (${response.statusText}): ${url}`);
      return null;
    }
    const arrayBuffer = await response.arrayBuffer();
    fs.writeFileSync(tempPath, Buffer.from(arrayBuffer));
    return tempPath;
  } catch (err) {
    console.warn(`[Publisher] Remote image download error: ${err.message}`);
    return null;
  }
}

async function publishPost(text, mediaPathOrUrl = null, taskId = null) {
  const { browser, page } = await getBrowserAndPage(false);
  let result = { success: false, message: '' };
  let localMediaToClean = null;

  try {
    if (taskId) await logTaskEvent(taskId, '🌐 Opening LinkedIn feed...');
    await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 50000 });
    await delay(3000, 4500);

    // 1. Locate and click "Start a post"
    // Modern LinkedIn uses a styled div or button inside the feed share container
    const startBtn = page.getByText('Start a post', { exact: false }).first();
    const startCount = await startBtn.count();

    if (startCount === 0) {
      // Fallback selector probe
      const fallbackBtn = page.locator(':is(button, div, span):has-text("Start a post"), [aria-label*="Start a post" i]').first();
      if ((await fallbackBtn.count()) === 0) {
        result.message = 'Could not find "Start a post" button on feed.';
        if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
        return result;
      }
      await fallbackBtn.click();
    } else {
      await startBtn.click();
    }

    if (taskId) await logTaskEvent(taskId, '📝 Post modal opened.');
    await delay(2000, 3500);

    // 2. Prepare media if provided (local path or remote URL)
    let finalMediaPath = null;
    if (mediaPathOrUrl) {
      if (typeof mediaPathOrUrl === 'string' && mediaPathOrUrl.startsWith('http')) {
        if (taskId) await logTaskEvent(taskId, '📥 Fetching post visual asset from remote CDN...');
        finalMediaPath = await downloadRemoteImage(mediaPathOrUrl);
        localMediaToClean = finalMediaPath;
      } else if (fs.existsSync(mediaPathOrUrl)) {
        finalMediaPath = mediaPathOrUrl;
      }
    }

    // 3. Attach Media if available
    if (finalMediaPath && fs.existsSync(finalMediaPath)) {
      if (taskId) await logTaskEvent(taskId, `🖼️ Attaching visual asset to post...`);
      try {
        const mediaBtn = page.locator('button[aria-label*="Media" i], button[aria-label*="photo" i]').first();
        if ((await mediaBtn.count()) > 0) {
          const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 10000 }).catch(() => null),
            mediaBtn.click().catch(() => {}),
          ]);

          if (fileChooser) {
            await fileChooser.setFiles(finalMediaPath);
            await delay(2500, 4000);

            // Click "Next" in photo preview modal if present
            const nextBtn = page.locator('button:text-is("Next"), button:has-text("Next")').first();
            if ((await nextBtn.count()) > 0) {
              await nextBtn.click();
              await delay(1500, 2500);
            }
          }
        }
      } catch (mediaErr) {
        console.warn('[Publisher] Media attachment warning:', mediaErr.message);
      }
    }

    // 4. Locate and focus the Tiptap / ProseMirror editor
    if (taskId) await logTaskEvent(taskId, '✍️ Inserting post copy into editor...');
    const editor = page.locator('div.tiptap.ProseMirror, div[role="textbox"][contenteditable="true"]').first();
    const editorCount = await editor.count();

    if (editorCount === 0) {
      result.message = 'Post text editor not found in modal.';
      if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
      return result;
    }

    await editor.click();
    await delay(600, 1000);
    await page.keyboard.insertText(text);
    await delay(2000, 3000);

    // 5. Click the "Post" button
    const primaryPostBtn = page.getByRole('button', { name: 'Post', exact: true }).first();
    const fallbackPostBtn = page.locator('button:text-is("Post"):visible, div[role="dialog"] button:has-text("Post"):visible').first();
    const postBtn = (await primaryPostBtn.count()) > 0 ? primaryPostBtn : fallbackPostBtn;

    if ((await postBtn.count()) > 0) {
      // Ensure the button is enabled
      await delay(1000, 1500);
      const isDisabled = await postBtn.isDisabled();
      if (isDisabled) {
        // Try triggering input event or pressing Enter
        await editor.press('Enter');
        await delay(1000, 1500);
      }

      if (taskId) await logTaskEvent(taskId, '🚀 Publishing post to LinkedIn...');
      await postBtn.click({ timeout: 15000 });
      await delay(4000, 6500);

      result.success = true;
      result.message = 'Post published to LinkedIn successfully!';

      await savePost({
        content: text,
        media_path: finalMediaPath || mediaPathOrUrl || '',
        status: 'PUBLISHED',
        published_at: new Date().toISOString(),
      });
      await logActivity('publisher', '📢', `Published LinkedIn post: "${text.slice(0, 35)}..."`);
      if (taskId) await logTaskEvent(taskId, '🎉 Post published to LinkedIn feed successfully!');

      // Push notification
      notifier.notifyPostPublished({
        content: text,
        mediaAttached: Boolean(finalMediaPath)
      }).catch(() => {});
    } else {
      result.message = 'Post submit button was not clickable.';
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
    }
  } catch (err) {
    result.message = `Publish error: ${err.message}`;
    if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
  } finally {
    // Clean up temporary downloaded image
    if (localMediaToClean && fs.existsSync(localMediaToClean)) {
      try { fs.unlinkSync(localMediaToClean); } catch (_) {}
    }
    await browser.close().catch(() => {});
  }

  return result;
}

const { BaseAgent } = require('../orchestrator/BaseAgent');
const { agentRegistry } = require('../orchestrator/AgentRegistry');

class PublisherAgent extends BaseAgent {
  constructor() {
    super('content-publisher');
  }

  async execute(context, payload) {
    const content = payload.copy || payload.content || payload.text || '';
    const mediaPath = payload.imageUrl || payload.mediaPath || payload.media_path || '';
    return await publishPost(content, mediaPath, context.task.taskId);
  }

  async recover(context, error) {
    return { recovered: false, retry: false, action: 'HALT', message: error.message };
  }
}

agentRegistry.register('PUBLISH_POST', new PublisherAgent());

module.exports = {
  publishPost,
  PublisherAgent,
};
