# Evidence

Output we kept from the real app, so the claims in the main README can be checked without an AWS sign-in. Account numbers and resource names are masked. Each file starts with the command that made it.

| File | What it shows | When |
| --- | --- | --- |
| [`rollback-drill.txt`](rollback-drill.txt) | The preview was rolled back one deployment in 2.1 seconds and put forward again in 1.6 seconds. Nothing was built again | December 31, 2026, 01:08 UTC |
| [`migrations-production.txt`](migrations-production.txt) | Production has all eleven migrations applied and none waiting | December 31, 2026 |
| [`migrations-preview.txt`](migrations-preview.txt) | The preview has the same eleven. Each one ran there first | December 31, 2026 |
| [`db-lint-production.txt`](db-lint-production.txt) | Amplify's own check of the production database's tables and access rules found nothing. It skipped the checks of functions, which need an extension that is not installed | December 31, 2026 |
| [`loosened.txt`](loosened.txt) | Every rule in the database loosened by machine in a throwaway copy: 58 generated, 49 caught, 9 that change nothing a visitor can reach, none missed | December 31, 2026 |
| [`integrations.txt`](integrations.txt) | The app has one integration, a single Bedrock model | December 31, 2026 |
| [`usage.txt`](usage.txt) | December's use of the free plan: 7.79 of 100 database hours, 0.044 of 5 server CPU hours, 1,355 pages made, no server errors | December 31, 2026 |
| [`mood-model-table.txt`](mood-model-table.txt) | The mood model table in the README, recounted for each of the eight moods. The last line of each block is the number in the README | December 31, 2026 |
| [`on-by-default.txt`](on-by-default.txt) | Three things Amplify does for production without being asked: skew protection is on, and its one cookie is the same for two separate browsers. A share picture comes from Amplify's cache the second time. The database has a window it can be restored to | December 31, 2026 |
| [`bedrock.md`](bedrock.md) | How the note check reaches Amazon Bedrock, what the server's role may do, and what the live site answered | December 30, 2026 |

`tests/readme.test.ts` fails if any file here holds an account number, a resource name or an email address.

## What is not here

The review text and the model's scores for each review are private, because the reviews are other people's words. So `mood-model-table.txt` can be read but not made again from this repository. The training bill is not here either.
