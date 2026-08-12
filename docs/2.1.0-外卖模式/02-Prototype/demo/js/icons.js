/** Ant Design Icons */
function antIcon(name, size) {
  const s = size || 20;
  return `<iconify-icon class="anticon" icon="ant-design:${name}" width="${s}" height="${s}"></iconify-icon>`;
}
