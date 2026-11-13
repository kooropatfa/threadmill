# Sketch - where files that git cannot hold go when a worktree is parked (decision 0302)

Parking keeps commits, staged changes and working files inside the repo, under rescue refs. What
is left are files git ignores and nothing rebuilds: `.env`, keys, local notes, generated media.
They are copied aside, checked against a manifest, and only then is the directory removed. Paths
below are placeholders.

## Option `home-archive` (recommended)

The folder the two manual cleanups already used (2026-11-06 and 2026-11-13):

```
~/Archiwum-worktree/
  repo-a/
    feat-x/                         <- the worktree
      2026-11-14T0912Z/             <- one folder per parking
        manifest.jsonl              <- every file: path, size, sha256
        files/
          .env.local
          docs/marketing/rolki/neg-budzik.png
```

Plain files, visible in Finder. They stay when the repo folder is deleted or cloned again. One
line in the config file points the archive at another disk.

## Option `inside-repo`

```
repo-a/.git/threadmill/archive/feat-x/2026-11-14T0912Z/{manifest.jsonl, files/...}
```

Nothing new in the home folder. Hidden, and gone when the repo folder is deleted or cloned again.

## Option `ask-path`

No default. The first `park` stops with "set the archive folder first" until the config file
names one, for example a folder on an external disk.
