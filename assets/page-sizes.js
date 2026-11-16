'use strict';
(function(root) {
  function dimensions(option) {
    if (!option || option.value === 'custom') return null;
    const [width, height] = option.dataset?.width
      ? [option.dataset.width, option.dataset.height].map(Number)
      : option.value.split(',').map(Number);
    return {width, height};
  }
  function fits(size, profile) {
    return !!size && Number.isFinite(size.width) && Number.isFinite(size.height)
      && size.width >= 1 && size.height >= 1
      && size.width <= profile.width && size.height <= profile.height;
  }
  function selection(options, width, height) {
    return [...options].find(option => {
      const size = dimensions(option);
      return size?.width === width && size?.height === height;
    })?.value || 'custom';
  }
  const api = {dimensions, fits, selection};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PageSizes = api;
})(typeof window === 'undefined' ? globalThis : window);
