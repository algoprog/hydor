
(() => {
  const viewer = document.getElementById('product-image');
  const image = viewer.querySelector('img');
  window.showHydorImage = (src, alt, title) => {
    image.src = src;
    image.alt = alt || title || '';
    viewer.querySelector('strong').textContent = title || 'Hydor';
    if (!viewer.open) viewer.showModal();
  };
  viewer.querySelector('[data-close-image]').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer.addEventListener('close', () => { image.removeAttribute('src'); });

})();
