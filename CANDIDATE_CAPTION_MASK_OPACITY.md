# Caption mask opacity candidate

Based on version 1.1.1. This candidate makes blocked caption masks follow the user's YouTube caption background opacity. It reads the player display setting when available, then YouTube's saved caption display settings, and finally the rendered caption background style.

The blocked text is replaced in the caption DOM before the translucent mask is shown, so the original word is not left underneath the mask. The observer also watches caption style changes so an opacity applied after the caption appears updates the mask.

Audio muting, caption matching, and ad handling are unchanged. This candidate has not yet been playback-tested by the user. Keep 1.1.0, 1.1.1, and main unchanged until the user tests and approves it.
