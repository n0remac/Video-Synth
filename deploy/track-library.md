# Local audio and private track library

The host dashboard can play and analyze audio selected from a local file, with no upload or microphone permission. Audience stages receive analysis frames, never the file or audio. The public demo continues to block the legacy Songs routes.

Optional private persistence uses a dedicated confidential Pocket ID OIDC client with PKCE. Register the exact HTTPS callback:
`https://signalpaint.noremac.dev/api/track-library/callback`.
No other apps' credentials or callback URLs should be reused.

Set these variables in an owner-readable systemd EnvironmentFile, never in Git:

- `SIGNAL_PAINT_OIDC_ISSUER=https://accounts.noremac.dev`
- `SIGNAL_PAINT_ORIGIN=https://signalpaint.noremac.dev`
- `SIGNAL_PAINT_OIDC_ID` and `SIGNAL_PAINT_OIDC_SECRET` from the dedicated client
- `SIGNAL_PAINT_SESSION_KEY` with 32 random bytes encoded as 64 hex digits
- `SIGNAL_PAINT_LIBRARY` with an absolute path outside release directories, accessible only to the service user

Restart only Signal Paint. Anonymous clients must see an enabled but signed-out library and receive 401 for track reads or writes. Verify Pocket ID login, callback, account isolation, playback, and sign-out before advertising the library. Files are limited to 50 MiB each and 600 MiB per account. Back up the private library separately if needed.
