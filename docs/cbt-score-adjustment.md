# CBT manual score adjustment

## Endpoint

`PATCH /api/cbt/exams/:examId/attempts/:attemptId/score`

Only a school administrator authenticated within the exam's school can use this
endpoint.

Request body:

```json
{
  "score": 18.5,
  "reason": "A marking discrepancy was confirmed during answer review."
}
```

The adjusted score must be between zero and the attempt's total marks. A reason
of 10–1000 characters is mandatory.

## Audit and result integrity

- Only submitted attempts can be adjusted.
- The backend verifies exam and attempt school ownership.
- Each adjustment appends the previous score, new score, reason, administrator
  ID and timestamp to an append-only adjustment history.
- Published or locked linked student results must first be reopened through the
  existing authorized result workflow.
- The adjusted attempt score is the value used by the existing CBT result-sync
  service. Administrators should synchronize the relevant exam again after
  changing a score.
- Existing student answer data and question-level automatic marking are not
  changed by this endpoint.

The normal student-facing exam and attempt endpoints do not expose the audit
history or answer keys.
