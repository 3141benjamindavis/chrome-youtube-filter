# Version 1.1.2 — Caption mask and navigation update

Based on version 1.1.1. This version removes the blocked text from the caption DOM and leaves the replacement span transparent. YouTube's own caption background supplies the color and opacity, so the filter does not add a second black layer or poll competing opacity sources.

The original blocked text is not retained underneath the replacement. Caption matching still operates on the saved original text held in the filter's data attribute.

The caption observer starts before the filter waits for timed caption data, watches for YouTube to replace the caption container, and remains active across video changes. Captured caption requests are tagged with their video ID so a new video cannot reuse the prior video's timing data. Newly opened tabs install the capture hooks when the filter attaches. A heartbeat check lets the desktop process reapply the filter if it stops running or gets out of sync with the current video.

Mute logs include the exact matched term or terms from the timed caption segment. A de-duplicated list of all matched terms is printed when captions load, when late captions are recovered, and when the video ends.

An empty word-timing response is reported once per video as an informational fallback message, with the source and timing-offset counts. It no longer emits a repeated warning that implies a fatal error.

Caption requests are shared while in flight and usable results are cached per video. If no usable caption data is available, retries wait 30 seconds. The several source-attempt messages are consolidated into one timing summary per video.

Saved on 2026-12-17 as branch 1.1.2. This version has not yet been playback-tested by the user. Keep 1.1.0, 1.1.1, and main unchanged until the user tests and approves it.
