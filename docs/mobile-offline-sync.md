# Mobile offline sync API

## Supported operation

POST /api/mobile-sync/operations accepts one narrowly scoped operation:

- operationId: unique client-generated ID
- feature: attendance-register
- operation: save-class-register
- payload: classId, sessionId, termId and attendance rows containing studentId and status (present, absent or late)

The route requires a valid mobile access token and the teacher role. The existing teacher attendance service revalidates teacher assignment, class, school, academic session and academic term.

## Idempotency and atomicity

- Operation IDs are unique per school and authenticated user.
- The server stores a SHA-256 hash of the operation payload.
- The operation record, attendance upserts and completed result are committed in one MongoDB transaction.
- A process crash before commit leaves neither a partial attendance write nor a permanently stuck processing record.
- Replaying a completed operation with identical data returns the stored result.
- Reusing an operation ID with different data returns HTTP 409.
- Concurrent requests cannot both apply the same operation: the unique operation key and transaction determine one winner.
- This endpoint requires MongoDB transaction support (a replica set or sharded cluster, as provided by MongoDB Atlas).

## Explicit exclusions

This endpoint does not accept GPS teacher clock-in/out, Paystack payments, CBT answers or final submissions, result publication, or arbitrary API calls. New operation types require separate validation and server-side authorization.
