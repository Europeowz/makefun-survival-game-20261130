import { DAY_LENGTH_SECONDS } from './config.js';

export class DayNight {
  constructor(dayLengthSeconds = DAY_LENGTH_SECONDS) {
    this.dayLengthSeconds = dayLengthSeconds;
    // 0 = midnight, 0.25 = sunrise, 0.5 = noon, 0.75 = sunset
    // Start at 0.25 (sunrise / dawn start of play)
    this.timeOfDay = 0.25;
    this.day = 1;
    this.weather = 'clear'; // 'clear' | 'rain'
    this._weatherTimer = 0;
  }

  update(dt) {
    this.timeOfDay += dt / this.dayLengthSeconds;
    if (this.timeOfDay >= 1) {
      this.timeOfDay -= 1;
      this.day += 1;
    }

    // Weather change logic (only during daytime: 0.25 to 0.75)
    if (this.timeOfDay >= 0.25 && this.timeOfDay <= 0.75) {
      this._weatherTimer += dt;
      if (this._weatherTimer > 30) {
        this._weatherTimer = 0;
        if (this.weather === 'clear') {
          if (Math.random() < 0.25) {
            this.weather = 'rain';
          }
        } else {
          if (Math.random() < 0.4) {
            this.weather = 'clear';
          }
        }
      }
    } else {
      this.weather = 'clear';
      this._weatherTimer = 0;
    }
  }

  setTime(t) {
    this.timeOfDay = ((t % 1) + 1) % 1;
  }

  isNight() {
    return this.timeOfDay < 0.23 || this.timeOfDay > 0.77;
  }

  isDusk() {
    return (this.timeOfDay >= 0.70 && this.timeOfDay <= 0.80) || (this.timeOfDay >= 0.20 && this.timeOfDay <= 0.28);
  }

  lightLevel() {
    const cosVal = Math.cos((this.timeOfDay - 0.5) * Math.PI * 2);
    const normalized = (cosVal + 1) / 2;
    return 0.15 + normalized * 0.85;
  }

  skyColors() {
    const t = this.timeOfDay;
    if (t < 0.2 || t > 0.8) {
      return { top: '#050814', bottom: '#0d1326' };
    } else if (t >= 0.2 && t < 0.3) {
      return { top: '#1c1b33', bottom: '#e07a5f' };
    } else if (t >= 0.3 && t < 0.7) {
      if (this.weather === 'rain') {
        return { top: '#3a4a59', bottom: '#5a6b7c' };
      }
      return { top: '#2b5876', bottom: '#4e4376' };
    } else {
      return { top: '#2a1a3a', bottom: '#d9534f' };
    }
  }
}
