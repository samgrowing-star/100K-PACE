import { readFileSync } from 'node:fs'
const vector = (name) =>
  'data:image/svg+xml;base64,' + readFileSync('brand/' + name + '.svg').toString('base64')
export const kit = vector('100K')
export const brand = vector('100K-PACE')
