# How the Amplify skill was used

plaza³ was built with a coding agent (Claude Code) that had the `aws-amplify` skill from the AWS Agent Toolkit. This page lists what the skill was used for. Every time below is copied from the agent's own session log, in UTC. Account numbers and addresses are left out.

## Installed

The skills were put on the computer on December 23, 2026, together with the AWS CLI. The installer was run by hand in a terminal, so its output is not in the session log and is not shown here. What can still be checked is the result:

```
$ aws --version
aws-cli/2.44.8 Python/3.15.3 Darwin/27.3.0 source/arm64

$ aws agent-toolkit list-installed-skills
        {
            "agent": "Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf)",
            "name": "aws-amplify",
            "path": "~/.agents/skills/aws-amplify/SKILL.md"
        },
```

The full list has the toolkit's other skills too. The folder's date is December 23, 17:04 in New York, which is 22:04 UTC, just before the first line below.

## Loaded and read

The skill was first loaded for an earlier idea, a map of shade in New York, which was dropped. It stayed loaded for plaza³, which began on December 26.

| Time (UTC) | From the log | What came of it |
| --- | --- | --- |
| Dec 23, 22:04:27 | `Skill {"skill": "aws-amplify", ...}` | The choice of Amplify Gen 3, with its own Postgres and sign-in |
| Dec 26, 01:27:22 | read `backend-local-setup.md` | |
| Dec 26, 01:27:31 | `aws amplifygen3 local init --type fullstack --skip-install` | A local database and sign-in in Docker |
| Dec 26, 01:41:18 | `aws amplifygen3 local migration apply` | The first table, in [`migrations/`](../migrations) |
| Dec 26, 03:55:22 | read `backend-auth-policies.md` | Row level security: visitors read approved notes and nothing else |
| Dec 26, 04:45:44 | `aws amplifygen3 create --name third-plaza` | The app on AWS |
| Dec 26, 04:45:56 | `aws amplifygen3 deploy -e preview` | The first preview |
| Dec 26, 04:58:45 | read `backend-postgres-best-practices.md` | A review of the policies and functions |
| Dec 26, 08:29:27 | read `deployment-deploy.md` and `backend-deploy.md` | Migrations are checked on the preview first |
| Dec 26, 17:05:50 | `aws amplifygen3 backend user create --env preview ...` | The reviewer's account. Nobody can sign up by themselves |
| Dec 28, 21:20:42 | read `backend-local-commands.md`, then `backend-auth-users.md` | The steps for a local reviewer in the README |
| Dec 28, 22:23:51 | read `metrics.md`, then `backend-environments.md` | How much of the free plan is used, and what happens when a database pauses |

## Rules from the skill that shaped the code

- A migration that has been applied is never edited. There are nine, and each change is a new file.
- A table's migration also sets who may use it. [`tests/policies.test.ts`](../tests/policies.test.ts) runs all of them in a Postgres inside the test, loosens every rule by machine (58 ways) and fails if one that matters goes unnoticed.
- Only the publishable key may reach the browser. The secret that lets a note in stays on the server, in Amplify's secrets.
- Production waits for a person to say yes.
