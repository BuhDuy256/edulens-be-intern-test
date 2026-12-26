# Business Behavior

> Status: Placeholder. Business rules and expected outcomes have not been decided.

Define observable behavior here before finalizing the [API contract](openapi.yaml), [database design](database.md), and automated tests. Keep request and response schemas in OpenAPI and storage details in the database document.

## Scope and assumptions

TODO: Separate assessment requirements from design assumptions. Define how to handle a previously unseen student, a note with no relevant information, and ambiguous information.

## Validation and extraction

TODO: Decide note length limits, empty or invalid input behavior, and how invalid extractor output is handled. State whether a failed update changes any stored data.

## Profile update rules

TODO: Define how skills, interests, experiences, and goals are added, withdrawn, corrected, or superseded. State what remains in the current profile and what must remain in history.

## Duplicate and conflicting notes

TODO: Define what counts as a duplicate, whether a repeated note creates history, and which information takes precedence when notes conflict. Record any assumptions about update ordering.

## History and source notes

TODO: Define what the recent changes log must show and how each change can be traced to the original note.

## Worked scenario

TODO: Use one student throughout. Fill in exact inputs and expected outcomes after the rules are decided. Reuse this scenario in the README and tests where practical.

| Step | Input or action | Expected current profile | Expected history or error |
| --- | --- | --- | --- |
| Initial state | TODO | TODO | TODO |
| Normal update | TODO: Exact note. | TODO | TODO |
| Repeated note | TODO: Repeat the chosen note. | TODO | TODO |
| Changed goal | TODO: Exact note. | TODO | TODO |
| Invalid update | TODO: Exact invalid input or extractor output. | TODO | TODO |

## Acceptance criteria

TODO: Write observable pass/fail criteria for the decided rules. Select 2–3 meaningful automated tests covering a normal update and tricky or invalid input. Check the saved profile and history as well as the HTTP response.

## Open questions and limitations

TODO: List unresolved decisions and agreed limitations. Resolve questions that affect expected test outcomes before implementation.
