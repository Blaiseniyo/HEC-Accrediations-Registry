import { createCn } from 'cn/config'

/**
 * Class-name merging that knows the app's own type scale (src/styles.css), so a size such as `text-stat`
 * and a colour such as `text-destructive` on the same element do not cancel each other out.
 */
export const cn = createCn({
  extend: { classGroups: { 'font-size': [{ text: ['page-title', 'card-title', 'stat', 'small'] }] } },
})
