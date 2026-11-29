// When this file exists, the Prisma CLI no longer loads .env on its own, so load it here.
// dotenv never overrides variables that are already set, so `dotenv run -f .env.test -- prisma …`
// (npm run db:test:prepare) still targets the test database.
// The connection URL itself lives in prisma/schema.prisma: url = env("DATABASE_URL").
import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
});
