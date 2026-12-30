export function buildingVideo(container) {
  const player = container.querySelector('video');
  const message = container.querySelector('.building-media__error');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function close() {
    if (!player.hasAttribute('src')) return;
    player.pause();
    player.removeAttribute('src');
    player.load();
    message.hidden = true;
  }

  player.addEventListener('error', () => {
    if (player.hasAttribute('src')) message.hidden = false;
  });

  return {
    open(id, name) {
      close();
      player.setAttribute('aria-label', name + '概念楼体短片');
      player.muted = true;
      player.src = './assets/building-clips/' + id + '.mp4';
      if (!reducedMotion.matches) player.play().catch(() => {});
    },
    close
  };
}
