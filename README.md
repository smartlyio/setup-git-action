
# setup-git-action

Action to setup git. It configures git access so it can commit and
push to branches. Git authenticates over HTTPS using a GitHub token
(the job's `GITHUB_TOKEN` or a minted GitHub App installation token),
so the token needs the relevant push/PR permissions rather than SSH
deploy-key access to protected branches.

## Inputs

| Input    | Required  | Description                                                              |
|----------|-----------|---------------------------------------------------------------------------|
| email    | no        | Email to use with git                                                    |
| username | no        | Username to use with git                                                 |
| token    | yes       | GitHub token (job `GITHUB_TOKEN` or a minted GitHub App token) used to authenticate to git over HTTPS |

## Commit author identity and the loop-guard convention

The `username` input defaults to the fixed string `Github Action`, unchanged
from this action's previous (SSH-based) major versions. Several downstream
consumers gate release/publish jobs on
`github.event.head_commit.author.name != 'Github Action'` as a loop guard, to
avoid re-triggering themselves on their own release commit. That default is
kept stable here deliberately, regardless of whether `token` is a plain
`GITHUB_TOKEN` or a minted GitHub App installation token: both are consumed
identically by this action, and the commit author name must not depend on
which one was passed in, or every consumer's loop guard would break
unpredictably. Do not change the `username` default without checking the
loop guards in consuming workflows first.

## Usage example

The action is used as follows:

```yaml
- uses: smartlyio/setup-git-action@v3
  with:
    token: ${{ secrets.GITHUB_TOKEN }}
```
