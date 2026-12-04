# CBT draft editing API

## Endpoints

- `GET /api/cbt/exams/:examId/edit` loads the full draft, including answer keys, for an authorized school administrator. It rejects exams with attempts.
- `PUT /api/cbt/exams/:examId` saves draft edits.

Requires an authenticated `school_admin` in the same school as the exam.

The request body uses the same fields as exam creation:

- `title`, `instructions`
- `classId`, `subjectId`, `sessionId`, `termId`
- `assessmentKey`
- `questions` (text, options, correctOptionIndex and marks)
- `durationMinutes`, `startsAt`, `endsAt`
- `shuffleQuestions`, `shuffleOptions`

The backend revalidates every referenced academic record, subject/class assignment,
question, schedule and assessment component. Assessment score settings are always
loaded from the server-side result scheme.

## Editing restrictions

- Only exams with `status: draft` can be edited.
- An exam with any student attempt cannot be edited, even if the exam remains a draft.
- Published and closed exams return HTTP 409.
- An exam belonging to another school is not disclosed and returns HTTP 404.
- Question IDs may change when the draft question list is replaced; this is safe
  because the endpoint rejects exams with existing attempts.

The existing create, publish, close, student-attempt and result-sync endpoints are
unchanged.
