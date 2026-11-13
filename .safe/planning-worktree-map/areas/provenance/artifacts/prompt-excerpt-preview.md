# Preview for decision 0201 - what a row can say once the transcript is gone

The example is invented. A worktree was started on 2 October by a session whose first prompt
began "Add a waiting list to the sign-up form, keep the current...". Claude deleted that
transcript in mid-November. You open the map in December.

| Option | The "what is it about" line | What sits on disk, in the repo's `.git` folder |
| --- | --- | --- |
| `excerpt` (recommended) | "Add a waiting list to the sign-up form, keep the current..." - started by session 6f1c2a9e on 2 Oct | up to 200 characters of that prompt, the session id, the date |
| `pointer` | started by session 6f1c2a9e on 2 Oct (the prompt itself is gone) | the session id and the date |
| `full` | the whole first prompt, however long | the whole first prompt |

In all three the map still shows the last commit subjects, the PR title and a plan title when
there are any; those come from git and do not expire.

While the transcript still exists (about the first six weeks) all three options show the same
thing. The choice only decides what is left afterwards.

The file is never part of a commit and is never pushed. It is copied when someone copies the
whole repository folder, `.git` included.
