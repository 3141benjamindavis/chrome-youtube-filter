# Mute buffer and explicit term candidate

Based on version 1.1.2. Timed profanity segments receive a 25 ms real-time buffer before and after their source interval. The buffer is converted to media time using the current playback rate, so it stays about the same duration when speed changes. The start buffer is added to the existing lookahead; the end buffer keeps the filter active through a short trailing interval. The mute logs include the original and buffered boundaries.

At 2x playback, each buffer is 50 ms in media time, or about 25 ms of real time. This candidate changes only the timed mute window; `main` and version 1.1.2 remain unchanged.

The language matcher uses exact entries for the two standalone terms and their single- and double-d joined spellings. Punctuation inside one token is stripped before checking those entries; missing letters are not guessed.

Status: Awaiting user playback testing.
