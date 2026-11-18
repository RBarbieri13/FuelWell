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

## Web release provenance

The public endpoint `/.well-known/fuelwell-release` returns the Git SHA embedded at build time. Local builds without a release binding return 503. A conflicting runtime SHA also returns 503. All responses use `Cache-Control: no-store`.

**Fly** uses schema 2. Its main-branch workflow checks that the successful CI commit matches a clean checkout, creates a Git archive of that commit, and passes the archive digest and commit to Docker. The image verifies both before building. The manifest reports the app URL and Fly's deployment image reference. The app URL can move between images.

**Vercel and iOS** use schema 1. For a Git-integrated build, the checkout must match `VERCEL_GIT_COMMIT_SHA`. For an approved CLI candidate without provider Git metadata, build in a clean checkout of the reviewed full SHA using `FUELWELL_RELEASE_GIT_SHA="$(git rev-parse HEAD)" vercel build`, then deploy that prebuilt output to the matching target. Configure preview or production consistently for both commands. For a remote builder without a Git directory, use an archive of the reviewed commit and supply the full SHA at build time. Git expands `tools/release/source-commit.txt` when creating the archive.

At the generated Vercel deployment URL, compare the manifest SHA and package version with the checkout and the deployment ID, URL and environment with Vercel's record. Supply those verified values to the iOS candidate workflow.
