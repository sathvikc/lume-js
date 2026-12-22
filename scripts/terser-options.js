/**
 * Terser settings shared by every minified build (scripts/build.js and the
 * CDN bundles) and by the build tests, so the tests minify exactly what ships.
 *
 * ecma 2020 matches the browser floor (Chrome 80 / Firefox 74 / Safari 13.1),
 * so terser may emit ES2020 syntax such as shorthand properties.
 *
 * typeofs: false keeps `typeof console !== 'undefined'` as written. By
 * default terser turns it into `void 0 !== console`, which throws a
 * ReferenceError where `console` is not defined: the very case src/utils/log.js
 * guards against.
 */
export const terserOptions = {
  ecma: 2020,
  compress: {
    passes: 2,
    hoist_funs: true,
    typeofs: false,

    unsafe: true,
    unsafe_comps: true,
    unsafe_methods: true,
  },
  mangle: {
    toplevel: true,
  },
  format: {
    comments: false,
  },
};
