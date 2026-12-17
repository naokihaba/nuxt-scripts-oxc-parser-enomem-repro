# @nuxt/scripts 1.x pins oxc-parser 0.140.x, which reserves 6 GiB during `nuxt generate`

Minimal reproduction for an issue in [nuxt/scripts](https://github.com/nuxt/scripts).

## Cause

1. `@nuxt/scripts@1.4.0` has `oxc-parser: ^0.140.0` in `dependencies`. For a `0.x` version, this range matches only `0.140.x`.
2. `@unhead/bundler`, `@nuxt/kit`, and `unctx` take `oxc-parser` as an optional peer dependency. The package manager gives them the `0.140.0` that `@nuxt/scripts` installs.
3. With `future.compatibilityVersion: 5`, Nuxt 4.7 adds the Unhead Vite plugin. The plugin calls `oxc-parser` with `experimentalRawTransfer: true`.
4. The raw transfer of `oxc-parser@0.140.0` creates a 6 GiB `ArrayBuffer`. On Linux, this mapping counts toward `Committed_AS`.
5. On our build host, the kernel then refuses to create the esbuild child process. The prerender fails with `Error: spawn ENOMEM`. See "Conditions for the failure" below.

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

The build completes in this container. The reproduction shows the 6 GiB reservation, not the `spawn ENOMEM` failure.

## Conditions for the failure

The `spawn ENOMEM` failure occurred on an AWS Amplify build host with these values:

| | value |
| --- | --- |
| Kernel | `4.14.355-287.777.amzn2.x86_64` |
| `MemTotal` | 7,988,576 kB |
| `SwapTotal` | 0 kB |
| `vm.overcommit_memory` | 0 |
| `MemAvailable` during the build | about 5.8 GiB |

The kernel version is a condition, not only the memory size. With `vm.overcommit_memory=0`, `__vm_enough_memory` in `mm/util.c` does a different check before and after Linux 5.2:

- Linux 5.1 and earlier, which includes 4.14: the kernel refuses a request that is larger than the free pages plus the reclaimable pages at that moment.
- Linux 5.2 and later: the kernel refuses only a request that is larger than the total RAM plus swap. The commit is [`8c7829b04c52`](https://github.com/torvalds/linux/commit/8c7829b04c523cdc732cb77f59f03320e09f3386), "mm: fix false-positive OVERCOMMIT_GUESS failures".

On the 4.14 host, the 6 GiB mapping is larger than the 5.8 GiB of available memory. On a host with Linux 5.2 or later and the same 7.6 GiB of memory, 6 GiB is smaller than the total RAM. I did not test such a host, but the check in the source permits the request.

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
