# Sketch - parked worktrees on the page (decision 0402)

After a park the directory is gone and the branch stays in the repo. The question is what the
page shows for it the next time it is generated. Names and dates are placeholders.

## Option `section` (recommended)

A closed section at the bottom of the list. Read-only: no tick boxes, nothing to select.

```
Zaparkowane   212 szt., 0 GB w katalogach                               [rozwiń]

  feat-x   feat/x
  PR #12: logowanie przez link
  Zaparkowany 2026-11-14. Praca leży: ten dysk, repo. GitHub, ostatnio widziany 2026-11-10.
  [Kopiuj polecenie przywrócenia]
```

Above the list, only when there is one:

```
Przerwana operacja: 1. Katalog old-run jest przygotowany do usunięcia i nieusunięty.
[Kopiuj polecenie, które ją dokończy albo cofnie]
```

## Option `count`

One line under the disk strip, no list:

```
Zaparkowane: 212. Przerwane operacje: 0.
```

## Option `none`

Parked worktrees are not on the page in v1. After a cleanup the page simply gets shorter.
