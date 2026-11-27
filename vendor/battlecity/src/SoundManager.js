var SoundManager = {
  output: null,
  play: function (sound) {
    if (window.oyuncakPaused || window.oyuncakMuted || document.hidden) return;
    if (SoundManager.output) SoundManager.output(sound);
  },
};
