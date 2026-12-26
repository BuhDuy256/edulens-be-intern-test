# Database Design

> Status: Placeholder. Database technology, schema, and update rules have not been decided.

Use the rules and expected outcomes in [Business behavior](behavior.md) to guide storage decisions. Keep this document focused on how those rules are persisted and enforced.

## Storage choice

TODO: Record the chosen database and why it fits this assessment. Add database setup instructions to the README when implemented.

## Schema

TODO: Define entities, fields, types, relationships, keys, and constraints. Link to the actual schema or migrations once they exist.

## Profile updates and history

TODO: Explain how the current profile, original notes, and changes are stored and linked. Define what happens when information is added, withdrawn, or superseded.

## Duplicate and conflicting updates

TODO: Describe the constraints and write operations that enforce the duplicate and conflict rules in [Business behavior](behavior.md). Define which database operations must succeed or fail together.

## Worked example

TODO: Show the expected stored state for the worked scenario in [Business behavior](behavior.md). Use the same scenario as the API examples and tests where practical.

## Assumptions and limitations

TODO: Record the final assumptions and limitations, including how a previously unseen student ID is handled.
