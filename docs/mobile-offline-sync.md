# Mobile offline sync API

## Supported operation

POST /api/mobile-sync/operations accepts one narrowly scoped operation:

- operationId: unique client-generated ID
- feature: attendance-register
- operation: save-class-register
- payload: classId, sessionId, termId and attendance rows containing studentId and status (present, absent or late)

The route requires a valid mobile access token and the teacher role. The existing teacher attendance service revalidates teacher assignment, class, school, academic session, academic term and each attendance write.

## Idempotency

- Operation IDs are unique per school and authenticated user.
- The server stores a SHA-256 hash of the operation payload.
- Replaying a completed operation with identical data returns the stored result.
- Reusing an operation ID with different data returns HTTP 409.
- A concurrent request for an operation still processing returns HTTP 409.
- Failed operations can be retried with the same ID and same payload. Attendance writes use the existing upsert behavior.

## Explicit exclusions

This endpoint does not accept GPS teacher clock-in/out, Paystack payments, CBT answers or final submissions, result publication, or arbitrary API calls. New operation types require separate validation and server-side authorization.
