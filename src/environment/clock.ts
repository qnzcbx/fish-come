// 只管理世界日历。动作、风雨动画与 Web Audio 都有自己的时间基准。
export class WorldClock {
  private epoch = Date.now();
  private last = Date.now();
  private civil = new Date(this.epoch);
  realtime = true;
  rate = 1;
  paused = false;
  now = () => this.epoch;
  get hour() {
    const d = this.civil;
    return (
      d.getHours() +
      d.getMinutes() / 60 +
      d.getSeconds() / 3600 +
      d.getMilliseconds() / 3600000
    );
  }
  update(wall = Date.now()) {
    const delta = Math.max(0, wall - this.last);
    this.last = wall;
    if (this.realtime) this.epoch = wall;
    else if (!this.paused) this.epoch += delta * this.rate;
    this.civil.setTime(this.epoch);
  }
  set(ms: number, paused = true) {
    if (!Number.isFinite(new Date(ms).getTime())) return;
    this.epoch = ms;
    this.realtime = false;
    this.paused = paused;
    this.last = Date.now();
    this.civil.setTime(ms);
  }
  at(hour: number) {
    const d = new Date(this.epoch);
    d.setHours(0, 0, 0, Math.round(hour * 3600000));
    this.set(d.getTime());
  }
  speed(rate: number) {
    this.update();
    this.realtime = false;
    this.paused = rate === 0;
    if (rate > 0 && Number.isFinite(rate)) this.rate = Math.min(rate, 7200);
  }
  live() {
    this.realtime = true;
    this.rate = 1;
    this.paused = false;
    this.update();
  }
}
