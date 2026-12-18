# Mute boundary buffer candidate

Based on version 1.1.2. Timed profanity segments receive a 100 ms buffer before and after their source interval. The start buffer adds 100 ms to the existing playback-rate-aware lookahead; the end buffer keeps the filter active through a short trailing interval. The mute logs include both the original and buffered boundaries.

At 2x playback, each 100 ms media-time buffer is about 50 ms of real time. This candidate changes only the timed mute window; `main` and version 1.1.2 remain unchanged.

Status: Awaiting user playback testing.
