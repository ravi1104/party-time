let _ctx: AudioContext | null = null;
let _ringId: ReturnType<typeof setInterval> | null = null;

const MASTER_VOLUME = 0.8;

function ctx(): AudioContext {
  if (typeof window === "undefined") {
    throw new Error("Audio unavailable");
  }

  if (!_ctx) {
    _ctx = new AudioContext();
  }

  if (_ctx.state === "suspended") {
    void _ctx.resume();
  }

  return _ctx;
}

function tone(
  freq: number,
  duration: number,
  {
    type = "sine" as OscillatorType,
    volume = 0.1,
    detune = 0,
    endFreq,
  }: {
    type?: OscillatorType;
    volume?: number;
    detune?: number;
    endFreq?: number;
  } = {}
) {
  try {
    const c = ctx();

    const osc = c.createOscillator();
    const gain = c.createGain();

    osc.type = type;
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(freq, c.currentTime);

    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        endFreq,
        c.currentTime + duration
      );
    }

    osc.connect(gain);
    gain.connect(c.destination);

    gain.gain.setValueAtTime(
      0.0001,
      c.currentTime
    );

    gain.gain.exponentialRampToValueAtTime(
      volume * MASTER_VOLUME,
      c.currentTime + 0.015
    );

    gain.gain.exponentialRampToValueAtTime(
      volume * MASTER_VOLUME * 0.5,
      c.currentTime + duration * 0.5
    );

    gain.gain.exponentialRampToValueAtTime(
      0.0001,
      c.currentTime + duration
    );

    osc.start();
    osc.stop(c.currentTime + duration);
  } catch {}
}

function bell(
  freq: number,
  duration: number,
  volume = 0.08
) {
  tone(freq, duration, {
    type: "sine",
    volume,
  });

  tone(freq * 2, duration * 0.7, {
    type: "triangle",
    volume: volume * 0.25,
  });

  tone(freq, duration, {
    type: "sine",
    volume: volume * 0.15,
    detune: 4,
  });
}

export function stopRingTone() {
  if (_ringId) {
    clearInterval(_ringId);
    _ringId = null;
  }
}

/* -------------------------------- */
/* OUTGOING CALL */
/* -------------------------------- */

export function playRingTone() {
  if (_ringId) return;

  const ring = () => {
    bell(700, 0.18);

    setTimeout(() => {
      bell(880, 0.18);
    }, 260);
  };

  ring();
  _ringId = setInterval(ring, 2200);
}

/* -------------------------------- */
/* INCOMING CALL */
/* -------------------------------- */

export function playIncomingRingTone() {
  if (_ringId) return;

  const ring = () => {
    bell(660, 0.2);

    setTimeout(() => {
      bell(830, 0.2);
    }, 220);

    setTimeout(() => {
      bell(990, 0.3);
    }, 480);
  };

  ring();
  _ringId = setInterval(ring, 2800);
}

/* -------------------------------- */
/* CALL CONNECTED */
/* -------------------------------- */

export function playCallConnectedTone() {
  stopRingTone();

  tone(700, 0.06, {
    volume: 0.05,
  });

  setTimeout(() => {
    tone(900, 0.12, {
      volume: 0.05,
    });
  }, 70);
}

/* -------------------------------- */
/* CALL ENDED */
/* -------------------------------- */

export function playCallEndTone() {
  stopRingTone();

  tone(900, 0.08, {
    type: "triangle",
    volume: 0.05,
    endFreq: 650,
  });

  setTimeout(() => {
    tone(650, 0.14, {
      type: "triangle",
      volume: 0.05,
      endFreq: 320,
    });
  }, 80);
}

/* -------------------------------- */
/* DICE ROLL */
/* -------------------------------- */

export function playDiceRollTone() {
  let delay = 0;

  for (let i = 0; i < 12; i++) {
    setTimeout(() => {
      const progress = i / 11;

      const freq =
        1000 -
        progress * 500 +
        (Math.random() * 100 - 50);

      tone(freq, 0.025, {
        type: "triangle",
        volume: 0.03,
      });
    }, delay);

    delay += 25 + i * 10;
  }
}

/* -------------------------------- */
/* DICE LAND */
/* -------------------------------- */

export function playDiceLandTone() {
  tone(420, 0.05, {
    type: "triangle",
    volume: 0.05,
  });

  setTimeout(() => {
    tone(320, 0.08, {
      type: "triangle",
      volume: 0.03,
    });
  }, 40);
}

/* -------------------------------- */
/* WIN SOUND */
/* -------------------------------- */

export function playWinSound() {
  const notes = [
    523,
    659,
    784,
    1047,
  ];

  notes.forEach((note, i) => {
    setTimeout(() => {
      bell(note, 0.18, 0.07);
    }, i * 100);
  });

  setTimeout(() => {
    bell(1319, 0.4, 0.09);
  }, 450);
}

/* -------------------------------- */
/* NOTIFICATION */
/* -------------------------------- */

export function playNotificationSound() {
  tone(900, 0.08, {
    volume: 0.05,
  });

  setTimeout(() => {
    tone(1200, 0.12, {
      volume: 0.04,
    });
  }, 50);
}

/* -------------------------------- */
/* SUCCESS */
/* -------------------------------- */

export function playSuccessSound() {
  bell(700, 0.08, 0.05);

  setTimeout(() => {
    bell(900, 0.08, 0.05);
  }, 80);

  setTimeout(() => {
    bell(1200, 0.22, 0.06);
  }, 160);
}