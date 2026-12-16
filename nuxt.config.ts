export default defineNuxtConfig({
  compatibilityDate: "2026-12-01",
  modules: ["@nuxt/scripts"],
  // Nuxt adds the Unhead Vite plugin (`@unhead/vue/vite`) in compatibility version 5.
  // The plugin calls oxc-parser with `experimentalRawTransfer: true`.
  future: {
    compatibilityVersion: 5,
  },
});
