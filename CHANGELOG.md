# Change log

## Candidate — Explicit term token matching

Base: `candidate/mute-boundary-buffer`. Awaiting playback testing.

- Uses exact entries for the two standalone terms and their single- and double-d joined spellings.
- Ignores punctuation inside one token before checking those exact entries; it does not guess missing letters.
- Keeps the reduced, playback-speed-aware mute buffer.

## Candidate — Explicit joined-term spellings

Base: `candidate/mute-boundary-buffer`. Awaiting playback testing.

- Replaces the flexible combined-term matcher with explicit whole-word entries for the standalone terms and the single- and double-d joined spellings.
- Keeps the reduced, playback-speed-aware mute buffer.

## Candidate — Mute boundary buffer

Base: 1.1.2. Awaiting playback testing.

- Adds a 25 ms real-time buffer before and after timed profanity segments, scaled by playback rate.
- Keeps `main` and numbered versions unchanged.

## 1.1.2 — Caption mask and navigation update

Saved: 2026-12-17. Untested by the user; `main` remains on 1.1.0. Recovery baseline: 1.1.1.

- Removes matched text and leaves the masking span transparent, so YouTube's own caption background supplies the selected opacity without an overlapping black layer.
- Removes the opacity polling and style observer added in earlier attempts, which could cause the overlay to flash as YouTube updated its settings.
- Starts caption masking before waiting for timed caption data and keeps the observer active across video navigation.
- Tags captured caption data with its video ID, rejects stale captions after a video switch, and installs caption capture on newly opened tabs.
- Restarts the page filter if its heartbeat stops or its active video no longer matches the current tab.
- Adds the matched term(s) to MUTE ON and MUTE OFF logs for misclassification review.
- Watches the player for caption-container replacement to reduce unmasked frames during video changes.
- Prints the unique blocked terms at video start and end, plus a refreshed list if timed captions load late.
- Reports missing word-level timing as a single informational entry per video, including the actual caption fallback source and available offsets.
- Shares concurrent caption fetches per video, caches usable results, waits 30 seconds before retrying unavailable data, and consolidates timing diagnostics into one summary per video.
- Simplifies religious name handling to standalone terms; removes phrase-dependent matching.

## 1.1.1 — Caption transcription tolerance

Date: 2026-12-12
Status: User tried briefly; promising, but the specific missed example was not confirmed.

- Added boundary-limited matches for common expressions captions may join into one token or punctuate inconsistently.
- Avoided general fuzzy matching to reduce accidental matches in ordinary words.
- Leaves audio timing, ad handling, and caption masking unchanged.
- Recovery baseline: 1.1.0.

## 1.1.0 — Major baseline

Date: 2026-12-12
Status: User designated as the approved major baseline.

- Carries forward the user-tested 1.0.6 audio toggle and ad-recovery behavior.
- Preserves the tested language-filter behavior from 1.0.5.
- main points to this exact numbered major branch.
## 1.0.6 — Keep timed muting out of YouTube toggle

Date: 2026-12-12
Status: User tested and approved.

- Uses the video element for timed word muting without toggling YouTube's persistent mute control.
- Restores the saved pre-mute video state and keeps ad audio recovery based on the saved pre-ad state.
- Leaves language matching, word timing, and caption masking unchanged.
## 1.0.5 — Language filter refinement

Date: 2026-12-12
Status: User tested and approved.

- Left the mild substitute “heck” unblocked.
- Removed the ordinary standalone “ball” match while retaining existing crude body-part terms.
- Added common slur families and spelling and inflection variants, using word boundaries to reduce accidental matches.
- Did not change ad handling, audio timing, or caption masking.
## 1.0.4 — Restore audio after ads

Date: 2026-12-12
Status: Candidate published on branch 1.0.4; awaiting user testing.

- Captures the mute state before an ad and restores unmuted playback if the ad leaves the player muted.
- Releases the filter's profanity mute during ads while respecting a mute state that existed before the filter acted.
- Leaves profanity matching, word timing, and caption masking unchanged.
- Recovery baseline: tested branch 1.0.3; a separate local snapshot was saved before this change.

## 1.0.3 — Heck-family coverage

Date: 2026-12-12  
Status: User tested; no regressions reported.

- Added whole-word matches for the requested base and common inflected forms, including the “heckish” form.
- Kept audio timing, mute behavior, caption masking, and video-navigation handling unchanged.
- Pre-change recovery copy: `local pre-change recovery copy`
- Version snapshot: `branch 1.0.3`

## 1.0.2 — Word-list coverage follow-up

Date: 2026-12-12  
Status: Published on GitHub; awaiting user testing.

- Expanded inflection coverage for the common blocked-term families, including plural and compound forms.
- Replaced a prefix-only family match with a full-term match so masking covers the whole recognized term.
- Added further whole-word matches for crude body-part slang.
- Kept whole-word boundaries on new grouped terms to reduce substring matches.
- Left audio timing, mute behavior, caption masking, and video-navigation handling unchanged.
- Preserved the removal requested in 1.0.1.
- Pre-change recovery copy: `local pre-change recovery copy`
- Version snapshot: `branch 1.0.2`

## 1.0.1 — Word-list expansion

Date: 2026-12-11  
Status: Published on GitHub; awaiting user testing.

- Added common inflections and variants of existing blocked terms.
- Added whole-word matches for additional crude body-part slang, including plural and common inflected forms.
- Removed the mild term the user identified as over-censoring.
- Left audio timing, mute behavior, caption masking, and video-navigation handling unchanged.
- Pre-change recovery copy: `local pre-change recovery copy`
- Version snapshot: `branch 1.0.1`

## 1.0.0 — User-approved baseline (local name: 1.0)

Date: 2026-12-11  
Status: User tested and approved as the basis for future work.

- Uses YouTube's timed caption segments directly for audio decisions, with a short playback-rate-aware lookahead.
- Retains black caption masking, video-change handling, and ad unmute handling.
- Full recovery copy: `branch 1.0`
