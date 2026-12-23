// Match the shop container, its 3% gutters and .cat in serviceCatalogue.css.
export function catalogueLayout(width: number) {
  const stacked = width < 860;
  const menuWidth = width < 1170 ? width * .94 * .67 : Math.min(width * .94 * .64, 1120);
  return { stacked, space: stacked ? width : width * .97 - menuWidth };
}
