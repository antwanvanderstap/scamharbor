/* Plays the short illustrated scenes in the guides.

   A scene is a <figure data-scene> holding one SVG. Each <g class="shot"> in it
   is a still with data-seconds, data-caption and, optionally, data-speaker.
   Parts of a shot move when they carry data-fx:

     fade | pop | up      appear at data-in (seconds), over data-dur
     fly | fly-back       travel from / to data-offset="x,y", in an arc
     buzz | pulse | rise  loop for as long as the shot is on screen

   Every frame is worked out from the clock alone, so a scene can be paused,
   stepped through, or drawn at any moment. Visitors who ask for reduced motion
   get the same shots as stills, with Back and Next. */

(function () {
  const clamp = (n) => Math.min(1, Math.max(0, n));
  const ease = (n) => 1 - Math.pow(1 - n, 3);

  function drawPart(el, t, atRest) {
    const start = Number(el.dataset.in || 0);
    const p = ease(clamp((t - start) / Number(el.dataset.dur || 0.5)));
    const since = t - start;
    let opacity = 1;
    let transform = 'none';

    switch (el.dataset.fx) {
      case 'fade':
        opacity = p;
        break;
      case 'pop':
        opacity = clamp(p * 2);
        transform = `scale(${0.6 + 0.4 * p})`;
        break;
      case 'up':
        opacity = p;
        transform = `translate(0px, ${40 * (1 - p)}px)`;
        break;
      case 'fly':
      case 'fly-back': {
        const [x, y] = el.dataset.offset.split(',').map(Number);
        const away = el.dataset.fx === 'fly' ? 1 - p : p;
        const arc = -70 * Math.sin(Math.PI * away);
        opacity = clamp((1 - away) * 5);
        transform = `translate(${x * away}px, ${y * away + arc}px)`;
        break;
      }
      case 'buzz': {
        const ringing = !atRest && since % 1.6 < 0.9;
        transform = ringing ? `rotate(${2.5 * Math.sin(since * 45)}deg)` : 'none';
        break;
      }
      case 'pulse':
        transform = `scale(${1 + 0.05 * Math.sin(since * 4)})`;
        break;
      case 'rise': {
        const loop = (((since / 2.4) % 1) + 1) % 1;
        opacity = Math.sin(Math.PI * loop) * 0.8;
        transform = `translate(0px, ${-36 * loop}px)`;
        break;
      }
    }
    el.style.opacity = opacity;
    el.style.transform = transform;
  }

  function setUp(figure) {
    const find = (name) => figure.querySelector(`[data-scene-${name}]`);
    const shots = [...figure.querySelectorAll('.shot')].map((el) => ({
      el,
      camera: el.querySelector('.camera'),
      parts: [...el.querySelectorAll('[data-fx]')],
      seconds: Number(el.dataset.seconds)
    }));
    const total = shots.reduce((sum, shot) => sum + shot.seconds, 0);
    const startOf = (i) => shots.slice(0, i).reduce((sum, shot) => sum + shot.seconds, 0);

    const start = find('start');
    const speaker = find('speaker');
    const caption = find('caption');
    const toggle = find('toggle');
    const back = find('back');
    const next = find('next');
    const bar = find('bar');
    const count = find('count');
    const stillsOnly = window.matchMedia('(prefers-reduced-motion: reduce)');

    let index = -1;
    let time = 0;        // seconds into the current shot
    let playing = false;
    let last = 0;

    function draw() {
      const shot = shots[index];
      shot.parts.forEach((el) => drawPart(el, time, time >= shot.seconds));
      if (shot.camera) {
        const zoom = stillsOnly.matches ? 1 : 1 + 0.035 * (time / shot.seconds);
        shot.camera.style.transform = `scale(${zoom})`;
      }
      const done = stillsOnly.matches ? (index + 1) / shots.length : (startOf(index) + time) / total;
      bar.style.width = `${done * 100}%`;
    }

    function show(i, at) {
      if (i !== index) {
        index = i;
        shots.forEach((shot, n) => shot.el.classList.toggle('is-on', n === i));
        const { caption: text, speaker: who } = shots[i].el.dataset;
        speaker.textContent = who ? `${who}: ` : '';
        caption.textContent = text;
        count.textContent = `${i + 1} of ${shots.length}`;
      }
      time = at;
      draw();
    }

    const finished = () => index === shots.length - 1 && time >= shots[index].seconds;

    function refresh() {
      toggle.textContent = playing ? 'Pause' : finished() ? 'Watch again' : 'Play';
      toggle.hidden = stillsOnly.matches;
      // aria-disabled, not disabled, so keyboard focus is not lost at either end
      back.setAttribute('aria-disabled', String(index === 0));
      next.setAttribute('aria-disabled', String(index === shots.length - 1));
    }

    function tick(now) {
      if (!playing) return;
      const step = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (time + step < shots[index].seconds) {
        show(index, time + step);
      } else if (index < shots.length - 1) {
        show(index + 1, 0);
        refresh();
      } else {
        show(index, shots[index].seconds);
        playing = false;
        refresh();
        return;
      }
      requestAnimationFrame(tick);
    }

    function play() {
      start.hidden = true;
      if (playing) return;
      if (finished()) show(0, 0);
      playing = true;
      last = performance.now();
      refresh();
      requestAnimationFrame(tick);
    }

    function pause() {
      playing = false;
      refresh();
    }

    // While paused, a step lands on the finished still rather than its first frame
    function stepTo(i) {
      if (i < 0 || i >= shots.length) return;
      start.hidden = true;
      show(i, playing ? 0 : shots[i].seconds);
      refresh();
    }

    start.addEventListener('click', () => { play(); toggle.focus({ preventScroll: true }); });
    toggle.addEventListener('click', () => (playing ? pause() : play()));
    back.addEventListener('click', () => stepTo(index - 1));
    next.addEventListener('click', () => stepTo(index + 1));
    document.addEventListener('visibilitychange', () => { if (document.hidden && playing) pause(); });

    function applyMotionSetting() {
      playing = false;
      const i = Math.max(index, 0);
      start.hidden = stillsOnly.matches || index > 0;
      show(i, stillsOnly.matches ? shots[i].seconds : 0);
      refresh();
    }
    stillsOnly.addEventListener('change', applyMotionSetting);

    figure.classList.add('is-ready');
    applyMotionSetting();
  }

  document.querySelectorAll('[data-scene]').forEach(setUp);
})();
