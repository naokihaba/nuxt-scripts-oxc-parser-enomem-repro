# @nuxt/scripts 1.x pins oxc-parser 0.140.x, which reserves 6 GiB during `nuxt generate`

Minimal reproduction for an issue in [nuxt/scripts](https://github.com/nuxt/scripts).

## Cause

1. `@nuxt/scripts@1.4.0` has `oxc-parser: ^0.140.0` in `dependencies`. For a `0.x` version, this range matches only `0.140.x`.
2. `@unhead/bundler`, `@nuxt/kit`, and `unctx` take `oxc-parser` as an optional peer dependency. The package manager gives them the `0.140.0` that `@nuxt/scripts` installs.
3. With `future.compatibilityVersion: 5`, Nuxt 4.7 adds the Unhead Vite plugin. The plugin calls `oxc-parser` with `experimentalRawTransfer: true`.
4. The raw transfer of `oxc-parser@0.140.0` creates a 6 GiB `ArrayBuffer`. On Linux, this mapping counts toward `Committed_AS`.
5. On a host with less memory than the reserved amount and no swap (for example 7.6 GiB), the kernel refuses to create the esbuild child process. The prerender fails with `Error: spawn ENOMEM`.

[oxc-project/oxc#31150](https://github.com/oxc-project/oxc/pull/31150) fixes the reservation in `oxc-parser@0.163.0`. `@nuxt/scripts` 2.x does not depend on `oxc-parser` ([nuxt/scripts#867](https://github.com/nuxt/scripts/pull/867)), but 1.x does.

## Reproduce (Linux)

```sh
pnpm install
pnpm measure
```

`pnpm measure` runs `nuxt generate` and prints the peak values from `/proc`.

## Results

Measured in a Linux arm64 container with Node.js 26, 16 GiB of memory, and no swap.

| | as is (`oxc-parser@0.140.0`) | with `pnpm.overrides: { "oxc-parser": "0.163.0" }` |
| --- | --- | --- |
| `Committed_AS` (system) | 0.82 GiB -> 7.44 GiB | 0.82 GiB -> 1.34 GiB |
| `VmData` (largest process) | 7.03 GiB | 0.97 GiB |
| Largest writable mapping | 6.00 GiB | 0.25 GiB |

This container has enough memory, so the build completes. The `spawn ENOMEM` failure occurs on a build host with 7.6 GiB of memory and no swap.

## Workaround

```json
{
  "pnpm": {
    "overrides": {
      "oxc-parser": "0.163.0"
    }
  }
}
```
