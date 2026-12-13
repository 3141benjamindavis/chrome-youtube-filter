# Candidate: Ad audio-state repair

This unnumbered candidate is based on 1.0.5 and is available on branch candidate/ad-audio-state.

Timed word muting now uses the video element without toggling YouTube's mute control. At ad boundaries, the filter uses the saved pre-ad state to restore audio and YouTube's control if the ad changes the player mute state.

Language matching, word timing, and caption masking are unchanged. Syntax validation passed; playback behavior still needs user testing. The 1.0.5 branch remains the recovery point.
