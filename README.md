This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## iOS candidate provenance

The iOS shell binds to a specific Vercel deployment. The Fly service has a separate web release workflow. For an approved candidate, use a clean checkout of the reviewed full Git SHA. A Vercel Git deployment supplies `VERCEL_GIT_COMMIT_SHA`. For a CLI deployment without Git metadata, pass the SHA of that exact checkout as the deployment-scoped **runtime** variable `FUELWELL_RELEASE_GIT_SHA`. Avoid project-wide defaults, which can survive a change of source.

At the generated deployment URL, verify that `/.well-known/fuelwell-release` returns HTTP 200 and schema version 1. Compare its Git SHA with the reviewed checkout, its package version with that checkout's package.json, and its deployment ID, URL and environment with Vercel's deployment record. Supply those verified values to the existing iOS candidate workflow. A missing or conflicting value returns HTTP 503. The manifest uses `Cache-Control: no-store` so an alias can follow a promotion without retaining the previous candidate's binding.
