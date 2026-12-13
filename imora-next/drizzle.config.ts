import { defineConfig } from 'drizzle-kit'

// `npm run db:generate` writes SQL migrations to ./drizzle from the schema;
// `npm run db:setup` (scripts/db.ts) applies them to the database in DATABASE_URL.
export default defineConfig({
  schema: './src/lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
})
