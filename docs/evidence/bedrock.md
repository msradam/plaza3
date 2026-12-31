# The note check on Amazon Bedrock

A new note is read once by `openai.gpt-oss-safeguard-20b`, an open safety model that Amazon Bedrock hosts. The code is `look()` in [`src/lib/server/look.ts`](../../src/lib/server/look.ts).

## How it got there

The AWS account was opened in December 2026. On December 29, 49 of the 50 on-demand request limits for Bedrock's runtime endpoint in us-east-2 were 0. That endpoint is the one Amplify's Bedrock integration grants (`bedrock:InvokeModel`), so the integration alone could not call the model.

Bedrock has a second endpoint for the same model, `bedrock-mantle`, which speaks OpenAI's chat format. It answered: 12 of 12 calls from a laptop returned 200 in 330 to 870 ms, with one word in the answer (`CLEAR`, `INSULT`, `PERSON` or `AD`) and the model's reasoning in a field of its own that the app does not read.

A deployed Amplify server in the default `scoped` mode may only do what its integrations grant, and the integration does not grant the second endpoint. So each environment has a role of its own and runs in `full` permissions mode, with a short policy written by hand. The request is signed with that role's credentials (SigV4, service `bedrock-mantle`), so there is no key in the code, in a variable or in a secret.

## What the server's role may do

This is the whole inline policy of the production role, with the resource names put into words. The preview's role is the same with the environment's name changed. Neither role has a managed policy attached.

| Statement | Actions | On what | Condition |
| --- | --- | --- | --- |
| PushLogs | `logs:CreateLogStream`, `logs:PutLogEvents` | The app's build log group and this environment's runtime log group | |
| CreateLogGroups | `logs:CreateLogGroup` | The same two log groups | |
| CacheInvalidation | `amplifygen3:StartCacheRevalidation`, `amplifygen3:ResetCache` | This environment's deployments | |
| BackendConnect | `amplifygen3:Connect` | This environment's backend branches | Same account only |
| BackendDatabaseToken | `signin:CreateOAuth2Token` | Amplify's own service principal | |
| NoteCheckWhenLimitsRise | `bedrock:InvokeModel`, `bedrock:InvokeModelWithResponseStream` | The one model, `openai.gpt-oss-safeguard-20b` | |
| NoteCheck | `bedrock-mantle:CreateInference` | The account's Bedrock projects | Only when the model is `openai.gpt-oss-safeguard-20b` |

The integration still does one job: it names the model and the region for the code, as the variables `BEDROCK_MODEL_ID` and `BEDROCK_REGION`.

## What it answered

| Where | Note | Answer | Time |
| --- | --- | --- | --- |
| Preview, December 30 | A plain hello | Public at once | 1.2 s |
| Preview, December 30 | A rude one | `held: insult` | |
| Production, December 30 | One labelled test note worded as an ad | `{"saved":true,"open":false,"held":"ad"}` | 4.1 s, the first call after a deploy |

The production row is kept as declined, where no visitor can read it.
