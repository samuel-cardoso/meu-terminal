/** @type {import('lint-staged').Configuration} */
export default {
  '*.{ts,tsx,mts,mjs}': ['eslint --fix', 'prettier --write'],
  '*.{json,md,yml,yaml,css,html}': ['prettier --write']
}
