export class Input {
  constructor() {
    this.keys = new Map();
    this.previousKeys = new Map();
    this.mouse = {
      x: 0,
      y: 0,
      down: false,
      clicked: false
    };
    this._listenersAttached = false;
  }

  attach(canvas) {
    if (this._listenersAttached) return;
    this._listenersAttached = true;

    window.addEventListener('keydown', (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF'].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.set(e.code, true);
    });

    window.addEventListener('keyup', (e) => {
      this.keys.set(e.code, false);
    });

    if (canvas) {
      canvas.addEventListener('mousemove', (e) => {
        const rect = canvas.getBoundingClientRect();
        this.mouse.x = e.clientX - rect.left;
        this.mouse.y = e.clientY - rect.top;
      });

      canvas.addEventListener('mousedown', (e) => {
        const rect = canvas.getBoundingClientRect();
        this.mouse.x = e.clientX - rect.left;
        this.mouse.y = e.clientY - rect.top;
        this.mouse.down = true;
        this.mouse.clicked = true;
      });

      canvas.addEventListener('mouseup', () => {
        this.mouse.down = false;
      });

      canvas.addEventListener('contextmenu', (e) => {
        e.preventDefault();
      });
    }
  }

  held(code) {
    return !!this.keys.get(code);
  }

  pressed(code) {
    const isHeld = !!this.keys.get(code);
    const wasHeld = !!this.previousKeys.get(code);
    return isHeld && !wasHeld;
  }

  endFrame() {
    this.previousKeys.clear();
    for (const [code, val] of this.keys.entries()) {
      this.previousKeys.set(code, val);
    }
    this.mouse.clicked = false;
  }
}
