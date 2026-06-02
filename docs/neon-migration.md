# Neon Migration Runbook

This project is configured to use Neon Postgres through Prisma.

## Environment Variables

Use these canonical variables in `.env.local` and in Vercel:

```env
DATABASE_URL="postgresql://USER:PASSWORD@EP-POOLER.REGION.aws.neon.tech/DB?sslmode=require"
DIRECT_URL="postgresql://USER:PASSWORD@EP.REGION.aws.neon.tech/DB?sslmode=require"
```

`DATABASE_URL` is the pooled connection string for the Next.js runtime.
`DIRECT_URL` is the unpooled connection string for Prisma migrations.

Legacy variables such as `POSTGRES_PRISMA_URL`, `POSTGRES_URL`, and
`POSTGRES_URL_NON_POOLING` are still supported as fallbacks, but new Neon
configuration should prefer `DATABASE_URL` and `DIRECT_URL`.

## First Migration

After adding the Neon URLs to `.env.local`, run:

```powershell
npm run db:migrate:local
```

This loads `.env.local`, sets the required Prisma environment variables, and
runs:

```powershell
npx prisma migrate deploy
```

## Optional Data Copy From RDS

If the old RDS database becomes reachable again, export and import with
Postgres tools:

```powershell
pg_dump --format=custom --no-owner --no-acl --file ssabiroad-rds.dump "%OLD_DATABASE_URL%"
pg_restore --no-owner --no-acl --dbname "%DIRECT_URL%" ssabiroad-rds.dump
```

Then run:

```powershell
npm run db:migrate:local
```

If the RDS endpoint remains unreachable, start Neon fresh with migrations and
let new production recognitions repopulate `location_recognitions`,
`RecognitionDecision`, feedback, and training rows.
