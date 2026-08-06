| Command                                                     | Description             |
| ----------------------------------------------------------- | ----------------------- |
| `npm run db:tables`                                         | List all tables         |
| `npm run db:table -- --table=users`                         | Inspect one table       |
| `npm run db:table -- --table=users --table=achievements`    | Inspect multiple tables |
| `npm run db:table -- --table=achievements --data --limit=5` | Show sample rows        |
| `npm run db:table -- --table=users --fast=true`             | Use estimated row count |
| `npm run db:schema`                                         | Dump all schemas        |
| ` npm run db:rows -- --table=mood_entries`                  | Check the table for its |
                                                              |                  content|


npm run db:reset         # drop & recreate public schema
npm run db:reset:tables  # drop all tables, keep other objects (views, types, etc.)
npm run db:reset:tables+seq
