# ChromeYoutubeFilter v1.0.6

Saved: 2026-12-12

This patch keeps timed word muting from changing YouTube's persistent mute control. It mutes the video element for matched intervals, restores the saved video state afterward, and retains the ad audio recovery behavior.

Language matching, word timing, and caption masking were unchanged.

Status: User tested and approved.

Recovery baseline: branch 1.0.5.