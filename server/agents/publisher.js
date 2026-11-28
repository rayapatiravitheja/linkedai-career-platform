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
    // 1. Prepare media beforehand if provided (local path or remote URL)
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

    if (taskId) await logTaskEvent(taskId, '🌐 Opening LinkedIn feed...');
    await page.goto('https://www.linkedin.com/feed/', { waitUntil: 'domcontentloaded', timeout: 50000 });
    await delay(3000, 4500);

    // 2. Locate and click "Start a post"
    const startTrigger = page.locator(
      'div[role="button"][aria-label*="Start a post" i], ' +
      'button[aria-label*="Start a post" i], ' +
      ':is(button, div[role="button"]):has-text("Start a post"), ' +
      'button.share-box-feed-entry__trigger'
    ).first();

    try {
      await startTrigger.waitFor({ state: 'visible', timeout: 25000 });
      await startTrigger.click();
    } catch (_) {
      const fallbackBtn = page.locator(':is(button, div, span):has-text("Start a post"), [aria-label*="Start a post" i]').first();
      if ((await fallbackBtn.count()) === 0) {
        result.message = 'Could not find "Start a post" button on feed.';
        if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
        return result;
      }
      await fallbackBtn.click({ force: true });
    }

    if (taskId) await logTaskEvent(taskId, '📝 Post modal opened.');
    await delay(2000, 3500);

    // 3. Locate and focus the Tiptap / ProseMirror editor FIRST before attaching media
    if (taskId) await logTaskEvent(taskId, '✍️ Inserting post copy into editor...');
    const editor = page.locator(
      'div.tiptap.ProseMirror, ' +
      'div[role="textbox"][contenteditable="true"], ' +
      'div[data-placeholder*="talk about" i], ' +
      'div[aria-label*="What do you want to talk about" i], ' +
      'div[aria-label*="Text editor" i], ' +
      'div.editor-content div[contenteditable="true"], ' +
      'div.share-creation-state__text-editor, ' +
      'div.ql-editor'
    ).first();

    try {
      await editor.waitFor({ state: 'visible', timeout: 20000 });
    } catch (_) {
      result.message = 'Post text editor not found in modal.';
      const errScreenshot = path.join(config.SCREENSHOTS_DIR, `editor_not_found_${Date.now()}.png`);
      await page.screenshot({ path: errScreenshot, fullPage: true }).catch(() => {});
      if (taskId) await logTaskEvent(taskId, `❌ ${result.message}`);
      return result;
    }

    await editor.click();
    await delay(600, 1000);
    await page.keyboard.insertText(text);
    await delay(1500, 2500);

    // 4. Attach Media if available (done AFTER post text is already typed)
    if (finalMediaPath && fs.existsSync(finalMediaPath)) {
      if (taskId) await logTaskEvent(taskId, '🖼️ Attaching visual asset to post...');
      try {
        const mediaBtn = page.locator(
          'button[aria-label*="Media" i], ' +
          'button[aria-label*="photo" i], ' +
          'button[aria-label*="image" i], ' +
          'button:has(svg[data-test-icon="image-medium"])'
        ).first();

        if ((await mediaBtn.count()) > 0) {
          const [fileChooser] = await Promise.all([
            page.waitForEvent('filechooser', { timeout: 12000 }).catch(() => null),
            mediaBtn.click().catch(() => {}),
          ]);

          if (fileChooser) {
            await fileChooser.setFiles(finalMediaPath);
            await delay(2500, 4000);

            // Wait for and click "Next" or "Done" in photo preview modal
            const nextBtn = page.locator(
              'button:text-is("Next"):visible, ' +
              'button:has-text("Next"):visible, ' +
              'button[aria-label*="Next" i]:visible, ' +
              'button:text-is("Done"):visible, ' +
              'button:has-text("Done"):visible, ' +
              'button[aria-label*="Done" i]:visible, ' +
              'button.share-box-footer__primary-btn:visible'
            ).first();

            try {
              await nextBtn.waitFor({ state: 'visible', timeout: 25000 });
              await delay(800, 1500);
              await nextBtn.click();
              await delay(2000, 3500);

              // Check if a secondary "Next" / "Done" is present (crop/tag modal)
              if ((await nextBtn.count()) > 0 && await nextBtn.isVisible().catch(() => false)) {
                await nextBtn.click().catch(() => {});
                await delay(1500, 2500);
              }
            } catch (nextErr) {
              console.warn('[Publisher] Photo confirmation button notice:', nextErr.message);
            }
          }
        }
      } catch (mediaErr) {
        console.warn('[Publisher] Media attachment warning:', mediaErr.message);
      }
    }

    // 5. Click the "Post" button (scoped to dialog)
    const postBtn = page.locator(
      ':is(dialog, [role="dialog"], div.share-box-modal, div.share-creation-state, div:has(div.tiptap.ProseMirror), div.share-box) button:has-text("Post"):visible, ' +
      'button.share-actions__primary-action:visible, ' +
      'button[data-control-name="share.post"]:visible, ' +
      'button.artdeco-button--primary:has-text("Post"):visible, ' +
      'button:has-text("Post"):visible'
    ).first();

    const postBtnCount = await postBtn.count();

    if (postBtnCount > 0) {
      await delay(1000, 1500);
      let isDisabled = await postBtn.isDisabled().catch(() => false);
      if (isDisabled) {
        // Trigger React change detection
        try {
          await editor.click();
          await page.keyboard.press('Space');
          await page.keyboard.press('Backspace');
          await delay(1000, 1500);
        } catch (_) {}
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
      const errScreenshot = path.join(config.SCREENSHOTS_DIR, `post_btn_not_found_${Date.now()}.png`);
      await page.screenshot({ path: errScreenshot, fullPage: true }).catch(() => {});
      if (taskId) await logTaskEvent(taskId, `⚠️ ${result.message}`);
    }
  } catch (err) {
    result.message = `Publish error: ${err.message}`;
    const errScreenshot = path.join(config.SCREENSHOTS_DIR, `publish_error_${Date.now()}.png`);
    await page.screenshot({ path: errScreenshot, fullPage: true }).catch(() => {});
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
