# ChromeYoutubeFilter v1.0.4

Saved: 2026-12-12

This patch addresses audio remaining muted around YouTube ads. It records the intended mute state before an ad, releases a filter-owned profanity mute during the ad, and restores playback audio if the ad leaves a previously unmuted player muted.

Profanity detection, timed muting, and caption masking are unchanged.

Status: Candidate on branch 1.0.4; awaiting user testing.

Recovery baseline: tested branch 1.0.3. A dated local snapshot of the 1.0.3 source was saved before editing.
