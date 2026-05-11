// Manages the single offscreen document used for DOM parsing. Both
// meta-title-runner and model-lookup-runner share this so they don't race
// each other when creating the doc, and so a torn-down doc gets revived on
// the next call instead of erroring out forever.
const OFFSCREEN_PATH = "offscreen.html";

let offscreenReady: Promise<void> | null = null;

async function createOffscreen(): Promise<void> {
  const has = await chrome.offscreen.hasDocument().catch(() => false);
  if (has) return;
  try {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_PATH,
      reasons: [chrome.offscreen.Reason.DOM_PARSER],
      justification: "Parse fetched HTML to extract metadata.",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    // Race: another caller created the document just before us.
    if (!/Only a single offscreen document/i.test(msg)) throw err;
  }
}

async function ensureOffscreen(): Promise<void> {
  if (offscreenReady) {
    try {
      await offscreenReady;
      const has = await chrome.offscreen.hasDocument().catch(() => false);
      if (has) return;
    } catch {
      // Fall through to recreate.
    }
    offscreenReady = null;
  }
  offscreenReady = createOffscreen();
  try {
    await offscreenReady;
  } catch (err) {
    offscreenReady = null;
    throw err;
  }
}

// Sends a parse request to the offscreen document. If the first attempt
// resolves with `undefined` (offscreen was torn down between our check and
// the message), force a recreate and retry once before giving up.
export async function sendToOffscreen<TRes>(message: unknown): Promise<TRes> {
  for (let attempt = 0; attempt < 2; attempt++) {
    await ensureOffscreen();
    const reply = (await chrome.runtime
      .sendMessage(message)
      .catch(() => undefined)) as TRes | undefined;
    if (reply !== undefined) return reply;
    offscreenReady = null;
  }
  throw new Error(
    "Offscreen parser did not respond. The offscreen page may have failed " +
      "to load — open chrome://extensions, click 'Inspect views: offscreen.html', " +
      "and check the console for errors.",
  );
}
