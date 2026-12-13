# Candidate: Ad audio-state repair

This unnumbered candidate is based on 1.0.5 and is available on branch candidate/ad-audio-state.

The filter now restores mute state through both YouTube's player controls and the video element. It also uses the captured pre-ad mute state when deciding whether to restore audio at the end of an ad.

Language matching, word timing, and caption masking are unchanged. Syntax validation passed; playback behavior still needs user testing. The 1.0.5 branch remains the recovery point.