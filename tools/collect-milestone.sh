#!/bin/bash
# Collect one Peasant branch into the run branch WITHOUT merging inside _safe (backlog 20260911-0010).
# Gate runs OUTSIDE the write-lock; the lock holds only the critical section, and inside it the merge
# is REDONE onto whatever the tip is now when the delta since the gated tip is record-only. That is
# what makes it survive a fleet that commits its beacons while the gate runs.
#   usage: bash tools/collect-milestone.sh <peasant-branch>
#   exit:  0 ok · 1 cannot proceed · 2 conflict · 3 gate red · 4 lost · 5 code moved · 6 write-lock busy
#          7 collected but UNPROVEN — the run branch moved and provenance could not be shown
#   1 means nothing landed and a retry needs a fixed cause; 7 means something DID land. Never
#   treat 7 as 4: on 4 the run branch is untouched, on 7 it has already moved.
# NOT PORTABLE: REPO and R below are this machine's absolute paths, and the collector is the
# ORCHESTRATOR's tool — it merges into the run branch and fast-forwards _safe. Edit them, or do not
# run it from another checkout. With no argument it exits 1 on the unbound $1 before touching git.
set -u
BR="$1"; REPO=/Users/m/projects/threadmill; R=/Users/m/projects/threadmill-worktrees
C=$R/_collect; SAFE=$R/_safe
[ -d "$SAFE" ] || { echo "$SAFE does not exist — the coordination worktree is missing"; exit 1; }
# `.safe` and NOTHING else. An earlier revision fell back to `.ledger` for "legacy compat" and that
# was worse than the hardcoding it replaced: record-location.mjs:38 says write intent NEVER resolves
# a legacy-only record (it hard-errors), so no writer ever locks `.ledger/.write-lock` — we would
# have taken a lock nobody contends and run the critical section with no mutual exclusion at all.
# `.gitignore` covers only `.safe/.write-lock/**`, so it would also drop an untracked owner file
# into a tracked record dir. A legacy record is a refusal, not a fallback.
REC=.safe
[ -d "$SAFE/$REC" ] || { echo "no $REC record directory in $SAFE$( [ -d "$SAFE/.ledger" ] || [ -d "$SAFE/.agents-hub" ] && printf ' (a legacy record is present; writers refuse those, so collection cannot be serialised — migrate it first)' )"; exit 1; }
LOCK=$SAFE/$REC/.write-lock
# An orphaned .write-lock is an EXPECTED state here, not an anomaly — a die() mid-section, a killed
# agent, an operator who stopped a session. safe-write.mjs therefore breaks a lock older than its
# STALE_LOCK_MS, and so must we; we READ that constant instead of re-declaring it, because a second
# copy is a second thing that can drift. No value, no run: a guessed staleness is worse than a stop.
# The regex demands the WHOLE literal — digits, then `;`. A partial read is the dangerous failure,
# not a missing one: `120_000` would yield 120, integer-divide to 0 seconds, and turn the breaker
# into a lock thief that deletes any lock a second old. Anything we cannot read whole, we refuse.
# From $SAFE, not $REPO: _safe is on the run branch, while $REPO's working tree is whatever branch
# the orchestrator's checkout happens to sit on and has nothing to do with the run. The same
# reasoning produced RUNREF below.
# What this does NOT do is guarantee one value fleet-wide: agents run safe-write.mjs from their own
# worktrees, and confer.mjs:186 already keeps a third copy of the constant. Reading the run branch's
# value removes OUR copy and picks the version the run is defined by; a single shared module is what
# would close the rest, and that is not this file's to build.
SW=$SAFE/skills/threadmill/bin/safe-write.mjs
# Say "the worktree is missing" as that, not as "the constant is unreadable". This script creates
# $C when it is absent but never $SAFE, and without this the next line's refusal would point an
# operator at a parsing problem in a file that is not there.
[ -r "$SW" ] || { echo "cannot read $SW — is the $SAFE worktree present and on the run branch?"; exit 1; }
STALE_MS=$(sed -n 's/^const STALE_LOCK_MS *= *\([0-9][0-9]*\) *;.*/\1/p' "$SW" | head -1)
[ -n "$STALE_MS" ] || { echo "cannot read STALE_LOCK_MS from $SW as a whole integer literal — refusing to guess a staleness"; exit 1; }
STALE_S=$(( STALE_MS / 1000 )); WAIT_S=${LOCK_TIMEOUT:-30}   # same knob, same default, as safe-write.mjs
[ "$STALE_S" -ge 1 ] || { echo "STALE_LOCK_MS=$STALE_MS in $SW is under one second — that would make every live lock look orphaned"; exit 1; }
# LOCK_TIMEOUT comes from a human, and the LOCK-BUSY message below tells that human to raise it — so
# a typo is on the tool's own happy path. Unvalidated it reaches `$(( ))` under `set -u`, where
# `abc` aborts the shell with "unbound variable" and exit 127, outside this table entirely, AFTER
# the gate has run. Verified on bash 3.2.57, which is what `#!/bin/bash` resolves to here.
case $WAIT_S in ''|*[!0-9]*) echo "LOCK_TIMEOUT=\"$WAIT_S\" is not a whole number of seconds"; exit 1 ;; esac
# 10# because bash arithmetic reads a leading zero as OCTAL while `test` reads base 10: `08` passes
# both guards above and then kills the shell at `$(( ))`, and `010` would silently become an
# 8-second wait. Zero is allowed — safe-write.mjs takes LOCK_TIMEOUT=0 to mean "do not wait", and
# the comment above promises the same knob, so refusing it here would break that promise.
WAIT_S=$((10#$WAIT_S))
# BSD wants -f %m, GNU wants -c %Y, and each prints something for the other's flag: GNU's -f is
# --file-system, so `stat -f %m` there treats %m as a FILE and still writes a filesystem block to
# stdout. Chaining them with || therefore concatenates garbage onto the answer. So we try both and
# accept only an all-digits result — an unreadable age must read as unknown, never as a number.
lockAge() {
  local m
  for m in "$(stat -f %m "$LOCK" 2>/dev/null)" "$(stat -c %Y "$LOCK" 2>/dev/null)"; do
    case $m in ''|*[!0-9]*) continue ;; esac
    echo $(( $(date +%s) - m )); return 0
  done
  return 1
}
# And the collector must stop MAKING the orphan it now knows how to break: every exit path releases
# the lock, including the ones that leave from inside the critical section. HELD is load-bearing —
# an unconditional cleanup here would delete a lock somebody ELSE holds on the LOCK-BUSY exit.
# But HELD only records that we TOOK it, never that we still have it: a critical section that
# outlives STALE_LOCK_MS — a long re-merge, or the machine sleeping, which is a first-class event in
# this repo — is one safe-write.mjs may legitimately break and take over. So we stamp a token in and
# release only what still carries it, and we say so out loud when it does not, because a lock taken
# out from under us means another writer was inside _safe while we were.
# HELD is set as early as it can be — the statement after the `mkdir` that wins — because from that
# moment the directory IS ours and any exit must clean it up. It is NOT atomic with the mkdir, and
# shell offers no way to make it so: a signal landing in between leaves a lock we own but have not
# recorded. That window is one statement wide and self-heals, since the next writer breaks it after
# STALE_LOCK_MS; it is stated rather than papered over. STAMPED says whether our token reached the
# owner file yet — the only way to read an EMPTY owner: before stamping it can only be our own
# half-made lock, after stamping it can only be somebody else's.
HELD=0; STAMPED=0; TOKEN="tz-$$-$(date +%s)-${RANDOM}"
INTRUDED=0   # set when our lock was broken while we held it — the exit code has to carry that
intruded() { INTRUDED=1; echo "  WARNING: $1 — another writer was inside $SAFE during our critical section.${2:+ $2}"; }
unlock() {
  [ "$HELD" = 1 ] || return 0
  # Snapshot BEFORE clearing. Both flags are per-acquisition and must be cleared here — the loop can
  # take the lock again — but the decision below depends on whether WE had stamped, so reading them
  # after the reset makes the empty-owner test constant and its warning unreachable.
  local wasStamped=$STAMPED
  HELD=0; STAMPED=0
  # A lock that VANISHED is not a quiet non-event: the only way it goes missing while we hold it is
  # that somebody broke it, which is the very thing worth saying out loud.
  [ -d "$LOCK" ] || { intruded "our write-lock is GONE — it was broken and removed while we held it"; return 0; }
  case "$(cat "$LOCK/owner" 2>/dev/null)" in
    *" $TOKEN") rm -rf "$LOCK" ;;
    "") if [ "$wasStamped" = 0 ]; then rm -rf "$LOCK"   # ours: taken, not yet stamped, nobody else can have written it
        else intruded "our write-lock was replaced by an unstamped one" "Leaving it alone."; fi ;;
    *) intruded "the write-lock is no longer ours" "Leaving their lock alone." ;;
  esac
}
trap unlock EXIT; trap 'unlock; exit 1' INT TERM
# symbolic-ref, not `rev-parse --abbrev-ref HEAD`, and the FULL ref is what we then resolve with.
# --abbrev-ref answers "HEAD" for a detached _safe, and every later lookup in $REPO would resolve
# the MAIN CHECKOUT's HEAD: verified, the collector gated, merged and fast-forwarded against a
# branch nobody asked for and reported COLLECTED while the work landed nowhere. It also answers
# "heads/run/x" when a TAG shares the branch's name, and a bare rev-parse of a name prefers the
# tag — so we carry refs/heads/... and never a name that git has to guess at. symbolic-ref simply
# fails when HEAD is not a branch, which is the guard and the value in one step.
RUNREF=$(git -C "$SAFE" symbolic-ref -q HEAD) || { echo "$SAFE is not on a branch — it must have the run branch checked out"; exit 1; }
RUN=${RUNREF#refs/heads/}                   # the readable name, for messages only
# A $C that was deleted but is still REGISTERED makes `worktree add` fail forever with git's raw
# "missing but already registered" until a human prunes. Every other refusal here names its cause
# and its fix, so this one prunes the stale registration and retries before giving up.
if [ ! -d "$C" ]; then
  git -C "$REPO" worktree add -q --detach "$C" "$RUNREF" 2>/dev/null \
    || { git -C "$REPO" worktree prune; git -C "$REPO" worktree add -q --detach "$C" "$RUNREF"; } \
    || { echo "cannot create the collection worktree at $C — see 'git -C $REPO worktree list'"; exit 1; }
fi
# The BRANCH wins over a same-named tag, for the reason spelled out at RUNREF above: a bare
# rev-parse prefers refs/tags/, so a release tag or a leftover from a rename would make the
# collector gate and merge the TAG's commit and then report COLLECTED for the branch. $BR is
# documented as "branch or commit", so this is a preference with a fallback, not a blind prefix.
resolveBr() { git -C "$REPO" rev-parse --verify -q "refs/heads/$BR^{commit}" || git -C "$REPO" rev-parse --verify -q "$BR^{commit}"; }
# Say the obvious thing early, by name, rather than three minutes later as a phantom merge conflict.
resolveBr >/dev/null || { echo "no such branch or commit: $BR"; exit 1; }
recRc=0          # git's OWN status from the last recordOnly, so the diagnosis quotes git, not our sentinel
recordOnly() {   # $1..$2 — true when the delta touches nothing the gate measures
  # The STATUS matters as much as the output. A failed `git diff` also prints nothing, and reading
  # that as "record-only" would re-merge onto a tip whose CODE changed and fast-forward _safe to it
  # — the gate silently skipped, reported as COLLECTED. A check that cannot run is not a pass.
  local out
  out=$(git -C "$REPO" diff --name-only "$1" "$2" -- . ":!$REC" ':!docs/handoffs') || { recRc=$?; return 2; }
  [ -z "$out" ]                                # 0 record-only · 1 code changed · 2 could not tell
}
mergeOnto() {    # $1 = tip → leaves _collect at the merge commit; merges $brSha, never the branch NAME
  git -C "$C" checkout -q --detach "$1" || return 1
  git -C "$C" merge -q --no-ff --no-edit -m "Merge branch '$BR' into $RUN" "$brSha"
}
conflict() {     # $1 = the tip the merge was ACTUALLY attempted onto, passed in at attempt time
  # mergeOnto returns 1 for a merge that CONFLICTED and for one that never started — a failed
  # checkout, a ref git will not merge. Calling both a conflict prints an empty file list under a
  # headline that blames the Peasant branch for the collector's own broken state. The unmerged list
  # is the evidence: no evidence, no conflict.
  u=$(git -C "$C" diff --name-only --diff-filter=U)
  [ -n "$u" ] || { echo "MERGE-FAILED: could not merge $BR onto ${1:0:7} at all — no conflicted files, so this is not a content conflict; git's reason is above"; exit 1; }
  echo "CONFLICT merging $BR onto ${1:0:7}:"; echo "$u"; exit 2
}
moved=0; movedN=0           # moved: why the LAST attempt gave up. movedN: how many attempts it was
for attempt in 1 2 3; do
  moved=0
  # Every attempt starts from a clean tree. Done once before the loop, a conflicted merge left by
  # the previous attempt survived into the next one, where it surfaced as a failing `checkout` and
  # was reported as a conflict against whatever the tip happened to be by then.
  git -C "$C" merge --abort 2>/dev/null; git -C "$C" reset -q --hard 2>/dev/null
  # Pin the Peasant branch to one sha for the whole attempt. $BR is a LIVE branch and an attempt
  # spans the gate — minutes. Re-resolving it later means the under-lock re-merge can merge code the
  # gate never ran on, and the provenance assertion can measure a commit that was never merged.
  # A branch that advances is picked up by the NEXT attempt, which re-gates, as it must be.
  # --verify, because a bare `rev-parse` ECHOES ITS ARGUMENT on failure: a branch deleted between
  # attempts (workspaces are retired when their PR lands) would pin brSha to the branch NAME and
  # die later as a phantom MERGE-FAILED.
  brSha=$(resolveBr) || { echo "$BR no longer resolves to a commit — it was deleted or rewritten mid-collection"; exit 1; }
  # --verify and refs/heads/, for the same reason as brSha above, plus one of its own: a bare
  # rev-parse prefers refs/tags/<name> over refs/heads/<name>, so a tag sharing the run branch's
  # name would make safeHead differ from now on every attempt and report FF-LOST with nothing lost.
  tip=$(git -C "$REPO" rev-parse --verify -q "$RUNREF") || { echo "the run branch $RUN no longer resolves — deleted or rewritten mid-collection"; exit 1; }
  mergeOnto "$tip" || conflict "$tip"
  echo "GATE on $(git -C "$C" rev-parse --short HEAD) (tip ${tip:0:7})"
  # Exit 3 means the Peasant's CODE is bad. A gate that could not START is not that, and saying so
  # would blame $BR for a broken environment — the last hole in the could-not-run rule the rest of
  # this file now follows.
  command -v node >/dev/null 2>&1 || { echo "cannot run the gate: node is not on PATH"; exit 1; }
  [ -f "$C/skills/threadmill/bin/selftest.mjs" ] || { echo "cannot run the gate: skills/threadmill/bin/selftest.mjs is missing from the merge of $BR onto ${tip:0:7} — it may be the run branch that moved it"; exit 1; }
  out=$(cd "$C" && node skills/threadmill/bin/selftest.mjs 2>&1); rc=$?
  echo "$out" | tail -2
  case $rc in
    0) ;;
    2) echo "GATE-COULD-NOT-RUN ($rc): the aggregate reserves exit 2 for a harness that could not start — the environment, not $BR"; exit 1 ;;
    *) echo "GATE-RED ($rc)"; exit 3 ;;
  esac
  # --- critical section: lock, then reconcile with whatever landed during the gate ---
  # The loop leaves in exactly two ways: holding the lock, or through the bound below. Nothing else
  # may skip that bound — three separate hangs in this loop's history were branches that did.
  # NONE is a sentinel no owner file can produce. An ownerless lock reads as "" — both writers mkdir
  # first and write owner second, so a kill in that window leaves exactly that — and an empty
  # sentinel would match it and swallow the break announcement for the commonest orphan shape.
  deadline=$(( $(date +%s) + WAIT_S )); DIR=${LOCK%/*}; NONE=$'\001none'; announced=$NONE; tried=0
  until mkdir "$LOCK" 2>/dev/null; do
    # Only "it is already there" is something waiting can cure, and the thing to test is the PARENT.
    # Testing $LOCK here would be wrong: a holder that released in that microsecond is an ordinary
    # contended release, and calling it a broken record directory aborts a healthy collection.
    { [ -d "$DIR" ] && [ -w "$DIR" ]; } || { echo "cannot create $LOCK — $DIR is missing or not writable"; exit 1; }
    age=$(lockAge) || age=                                      # unreadable → unknown; never a guessed age
    owner=$(cat "$LOCK/owner" 2>/dev/null)
    if [ -n "$age" ] && [ "$age" -gt "$STALE_S" ]; then
      # Break BEFORE the bound is consulted: a lock we are allowed to remove is never a reason to
      # give up, however late we found it. Remove IN PLACE, the way safe-write.mjs does — this is
      # the shared discipline, and the ticket asked for it rather than a new protocol of our own.
      #
      # A rename-to-a-stash was tried here and reverted. It read better — rename(2) is atomic, so a
      # successful mv proves WHICH directory moved — but `mv dir existing-dir` does not replace,
      # it NESTS, and returns 0 (verified). A leftover stash therefore turned the break into
      # `.write-lock/.write-lock/owner` with a fresh mtime and no owner file: the orphan hidden, the
      # age reset, and every breaker including safe-write.mjs's locked out for another two minutes.
      # The put-back had the same flaw in reverse, silently nesting into a new holder's lock. The
      # trap knew nothing about the stash, and the second stat re-introduced the `-f || -c` chain
      # lockAge exists to avoid, failing OPEN onto a live lock. Four ways to corrupt the thing we
      # were protecting, to buy one log line.
      #
      # So: remove, then look. That cannot tell "we freed it" from "we freed it and a competitor
      # took it", so a break is occasionally not announced — a missing line, never a wrong action,
      # and the LOCK-BUSY verdict below still describes whatever is actually there.
      # Re-measure immediately before removing. Four subprocesses ran between the first stat and
      # here (two stats, a date, a cat); safe-write.mjs's statSync→rmSync window is sub-millisecond
      # and ours is not. If the holder released and a fresh writer took the path in that gap,
      # deleting it would put two writers inside _safe.
      age2=$(lockAge) || age2=
      if [ -n "$age2" ] && [ "$age2" -gt "$STALE_S" ]; then
        tried=1                              # a removal was ATTEMPTED — the NOT REMOVABLE verdict
        rm -rf "$LOCK" 2>/dev/null           # below may only be claimed once this is true
        if [ ! -e "$LOCK" ]; then
          [ "$owner" = "$announced" ] || echo "  BROKE the write-lock: it was ${age2}s old (> ${STALE_S}s), presumed orphaned; it said: $owner"
          announced=$owner                   # once per DISTINCT orphan, not once per poll
          mkdir "$LOCK" 2>/dev/null && break # we freed it: take it HERE, so the bound below never
        fi                                   # has to make an exception for a break that worked
      fi
    fi
    # THE BOUND, and nothing gates it. Every earlier shape of this loop had some branch that could
    # slip past it — a `continue`, then a `[ -d "$LOCK" ]` — and every one of them was a silent
    # hang. `-e`, not `-d`: a regular FILE at the lock path fails mkdir with EEXIST forever and is
    # not a directory. And a mkdir that fails with the path FREE (out of space, quota) will never
    # start working either, so it gets its own diagnosis rather than an eternal sleep.
    if [ "$(date +%s)" -ge "$deadline" ]; then   # -ge, so LOCK_TIMEOUT=0 really is "do not wait"
      if [ -e "$LOCK" ]; then
        a=$(lockAge) || a=; o=$(cat "$LOCK/owner" 2>/dev/null)
        if [ -n "$a" ] && [ "$a" -gt "$STALE_S" ] && [ $tried -eq 1 ]; then
          echo "LOCK-BUSY: $LOCK still there after ${WAIT_S}s — age ${a}s, stale but NOT REMOVABLE; it says: $o"
          echo "  it is orphaned and will not delete — fix the permissions or flags on $LOCK by hand."
        elif [ -n "$a" ] && [ "$a" -gt "$STALE_S" ]; then
          # Stale NOW, but no removal was ever attempted — its age was unreadable while we waited.
          # Accusing it of refusing to delete would name a failure that never happened.
          echo "LOCK-BUSY: $LOCK still there after ${WAIT_S}s — age ${a}s, stale, but its age was unreadable while we waited so no break was attempted; it says: $o"
          echo "  re-run; if it persists, inspect $LOCK by hand."
        else
          if [ -n "$a" ]; then st="age ${a}s, not stale"; else st="age unknown"; fi
          echo "LOCK-BUSY: $LOCK still there after ${WAIT_S}s — $st; it says: $o"
          # The bound tests -e, not -d, so this arm is also reached when a plain FILE sits at the
          # lock path. No writer can hold a file, and removing it by hand IS the fix — the opposite
          # of the advice a real holder needs.
          if [ -d "$LOCK" ]; then
            # Age alone cannot tell a live holder from an orphan younger than the threshold — and a
            # Peasant killed seconds ago is this milestone's own scenario. Say what is known.
            echo "  it is younger than the ${STALE_S}s staleness threshold, so it cannot be broken yet: either a live writer holds it, or it was orphaned moments ago."
            echo "  Wait for it to age past ${STALE_S}s and re-run, or raise LOCK_TIMEOUT — do NOT remove it by hand while it may still be live."
          else
            echo "  it is NOT a directory, so no writer holds it — remove $LOCK by hand."
          fi
        fi
        exit 6
      fi
      echo "cannot create $LOCK after ${WAIT_S}s with NOTHING in the way — mkdir keeps failing; out of space or quota?"
      exit 1
    fi
    sleep 0.3
  done
  HELD=1                                      # earliest possible; see the note on the flags above
  # If this fails the directory we just made is gone, which means somebody broke it — so what sits
  # there now may be THEIR replacement, and a bare rm here would be the one release path in the file
  # that never checks. `unlock` applies the usual rules; it cannot be certain in the empty-owner
  # case either, but it is the best reading available and the only one used anywhere else. The
  # message says we are giving the section up, not what unlock decided — unlock says that itself.
  echo "$$ $(date -u +%FT%TZ) orchestrator-collect $BR $TOKEN" > "$LOCK/owner" || {
    echo "cannot write $LOCK/owner — giving up the critical section"; unlock; exit 1; }
  STAMPED=1
  now=$(git -C "$REPO" rev-parse --verify -q "$RUNREF") || { echo "the run branch $RUN stopped resolving inside the critical section"; exit 1; }
  if [ "$now" != "$tip" ]; then
    recordOnly "$tip" "$now"; rcRec=$?
    case $rcRec in
      0) echo "  tip moved ${tip:0:7} → ${now:0:7}, record-only — re-merging under the lock (gate still valid)"
         mergeOnto "$now" || conflict "$now" ;;   # a conflict is NOT a race: diagnose it on the tip it happened on
      1) echo "  tip moved and CODE changed — releasing and re-gating"; unlock; moved=1; movedN=$((movedN+1)); continue ;;
      # Failing closed was right; saying "CODE changed" about it was not. That claim would burn all
      # three attempts and end at CODE-MOVED, telling the operator the fleet is busy and a retry will
      # work, when the repository is broken.
      *) echo "  cannot tell what moved: git diff ${tip:0:7}..${now:0:7} exited $recRc — this is the repository, not the fleet"; unlock; exit 1 ;;
    esac
  fi
  safeHead=$(git -C "$SAFE" rev-parse --verify -q HEAD) || { echo "cannot read HEAD in $SAFE"; unlock; exit 1; }
  if [ "$safeHead" = "$now" ]; then
    # --verify, because a bare rev-parse ECHOES "HEAD" on failure and `merge --ff-only HEAD` then
    # returns 0 ("Already up to date"): the fast-forward would be reported as SUCCEEDED and the run
    # would exit 7 claiming something landed, having moved nothing at all.
    sha=$(git -C "$C" rev-parse --verify -q HEAD) || { echo "cannot read HEAD in $C — the collection worktree is broken"; unlock; exit 1; }
    git -C "$SAFE" merge -q --ff-only "$sha"; rc2=$?
    afterFF=$(git -C "$SAFE" rev-parse --verify -q HEAD) || afterFF=
    unlock
    [ $rc2 -eq 0 ] || { echo "FF-FAILED ($rc2)"; exit 4; }
    # `merge --no-ff` creates NO commit when the branch is already an ancestor — "Already up to
    # date", exit 0 — so a re-run on a collected branch reaches here with _safe unmoved and used to
    # print COLLECTED over a no-op. The run branch either moved or it did not; that is the fact.
    if [ -n "$afterFF" ] && [ "$afterFF" = "$safeHead" ]; then
      echo "NOTHING TO COLLECT: $BR (${brSha:0:7}) is already in $RUN — nothing merged, $RUN did not move"; exit 0
    fi
    # A check whose failure looks exactly like no check is not a check. This is the one assertion
    # that says the Peasant's work is actually IN the run branch, so it speaks either way.
    git -C "$REPO" merge-base --is-ancestor "$brSha" "$RUNREF"; rcAnc=$?
    # --is-ancestor answers 1 for "no" and MORE than 1 for "I could not tell". Both leave the work
    # unproven — so both exit 7 — but they are different things and must not share a sentence.
    if [ $rcAnc -eq 0 ]; then
      echo "PROVENANCE ok: $BR (${brSha:0:7}) is an ancestor of $RUN"
    elif [ $rcAnc -gt 1 ]; then
      echo "PROVENANCE UNCHECKED: the fast-forward succeeded and $RUN has MOVED, but merge-base could not run (rc $rcAnc), so nothing is proven either way. Do not retry; inspect $RUN."; exit 7
    else
      # NOT exit 4. The fast-forward above SUCCEEDED, so the run branch has moved; "lost" would tell
      # a caller the opposite of what happened and invite a retry on top of work that landed.
      echo "PROVENANCE UNPROVEN: the fast-forward succeeded and $RUN has MOVED, but ${brSha:0:7} — the commit this run merged — is not an ancestor of it. Do not retry; inspect $RUN."; exit 7
    fi
    # ${sha} is what THIS run produced. Re-reading $RUNREF here would name whatever landed after
    # `unlock` — a beacon commit from any writer — as the commit we collected to.
    # An intrusion is not a footnote on a success. `unlock` printed a WARNING, but the exit code is
    # what a caller keys on, and 0 would read as "collected, nothing to see". 7 is the right shape:
    # something DID land, and we cannot vouch for the conditions it landed under.
    [ $INTRUDED -eq 0 ] || { echo "COLLECTED-UNPROVEN: $BR -> ${sha:0:7} landed, but our write-lock was broken during the critical section, so the fast-forward ran without mutual exclusion. Inspect $RUN."; exit 7; }
    echo "COLLECTED $BR -> ${sha:0:7}"; exit 0
  fi
  unlock; echo "  _safe moved under us (_safe at ${safeHead:0:7}, run tip ${now:0:7}) — retry $attempt"
done
[ $moved -eq 0 ] || { echo "CODE-MOVED: the run branch changed code under the gate on $movedN of 3 attempts, including the last — nothing was collected, and nothing was lost"; exit 5; }
echo "FF-LOST after 3 attempts"; exit 4
