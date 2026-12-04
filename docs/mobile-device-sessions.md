# Mobile device sessions

Mobile clients opt into the mobile token lifecycle by sending these headers on either login endpoint:

- `X-Client-Type: mobile`
- `X-Device-Id: <stable app-generated device identifier>`
- `X-Device-Name: <human-readable device name>`
- `X-Device-Platform: ios|android`

Existing browser clients omit `X-Client-Type` and retain the existing cookie and seven-day access-token behavior.

## Endpoints

### Login

- `POST /api/auth/login` for school administrators, teachers, parents and super administrators.
- `POST /api/auth/student-login` for students.

A mobile login returns `data.token` (15-minute access token), `data.refreshToken` (opaque 30-day refresh token), and `data.user`. The refresh token must be stored only in platform secure storage.

### Refresh

`POST /api/auth/refresh`

Request body:

```json
{ "refreshToken": "<current refresh token>" }
```

Returns a new access token and a rotated refresh token. The previous refresh token is invalidated. Reuse of a previously rotated token revokes the device session.

### Current device logout

`POST /api/auth/logout` with the access token in the Authorization header. The device session is revoked immediately; its access token is rejected by the authentication middleware.

### List active devices

`GET /api/auth/devices` with an access token. Returns only the authenticated user's active, unexpired mobile sessions and marks the current device.

### Revoke a device

`DELETE /api/auth/devices/:sessionId` with an access token. The session must belong to the authenticated user.

Changing the user's password revokes all of that user's mobile device sessions.

## Security notes

- Refresh tokens are cryptographically random and only SHA-256 hashes are stored.
- Access tokens for mobile sessions expire after 15 minutes and include a server-checked session identifier.
- Every protected request using a mobile token checks that its device session is still active.
- Refresh-token rotation uses a conditional database update to prevent two requests from successfully rotating the same token.
- School context and role continue to come from the verified user record and signed access token; the client cannot select a school by supplying a refresh token.
- Never log or place access/refresh tokens in URLs, analytics events, crash reports, or ordinary local storage.


## First-login password enforcement

Accounts flagged with `mustChangePassword` can only call the current-user, logout, and change-password authentication endpoints. All other protected API requests return HTTP 403 with code `PASSWORD_CHANGE_REQUIRED` until the password is changed. The mobile app should route users with this response to the password-change screen.
