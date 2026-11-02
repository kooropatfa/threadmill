# Why "done" means all checks, all comments, and approved

**Rule** (`skills/threadmill/references/phases.md` → Phase 5, definition of done): a PR is done only
when every check is green (not only the required ones), every review comment is addressed, and the
PR is approved. Unreadable status is a blocker, never a pass.

## "Required checks green" is the classic premature finish line

The tempting stop is the moment the branch-protection checks go green, while a non-required check
(`codecov/patch`, a coverage delta, an optional linter) is still red or a bot review thread is still
open. A wave gate that trusted that moment would release the next milestone on top of an unfinished
PR. Hence the three-part definition, polled together on every wakeup, and "it isn't a required
check" is not by itself a justification for ignoring one.

## The fine-grained PAT story (Checks API vs Actions API)

`gh pr checks` and `gh pr view --json statusCheckRollup` go through GitHub's **Checks API**.
Fine-grained personal access tokens cannot read it: they return
`403 "Resource not accessible by personal access token"`, and there is no grantable `checks`
permission for fine-grained PATs.

The **Actions API** does work with the **Actions: Read** repository permission:
`gh run list --branch <branch>`, then `gh run view <run-id>` or `gh run view <run-id> --log-failed`.
So the monitor prefers `gh run list` / `gh run view` for programmatic status. If even those return
403, the token is missing **Actions: Read**, and that is the blocker to fix or escalate before the
monitor loop can work at all.

The lesson that became the rule: an agent that cannot read the status must not conflate "I can't
read it" with "it is green."
