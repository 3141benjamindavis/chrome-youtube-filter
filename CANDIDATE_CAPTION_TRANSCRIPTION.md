# Candidate: Caption transcription tolerance

This unnumbered candidate is based on 1.0.6 and is available on branch candidate/caption-transcription-variants.

It adds boundary-limited matches for a small set of common expressions that captions may join into one token or punctuate inconsistently. The rules operate on the original caption text, preserving match positions for the existing masking and timed-audio logic. It does not use general edit-distance matching, which could match ordinary words by mistake.

Audio timing, ad handling, and caption masking are otherwise unchanged. Syntax validation passed; playback behavior still needs user testing.