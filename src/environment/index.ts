import { WorldClock } from "./clock";
import { Daylight } from "./daylight";
import { WeatherSystem, type Climate } from "./weather";

export function environment() {
  const clock = new WorldClock(),
    sky = new Daylight(),
    weather = new WeatherSystem();
  let time = 0,
    revision = 0;
  function update(dt: number) {
    time += dt;
    clock.update();
    weather.update(dt);
    sky.update(clock.hour, weather, time);
  }
  function preview(hour: number, kind?: Climate) {
    clock.at(hour);
    if (kind) weather.set(kind, true);
    update(0);
    revision++;
  }
  update(0);
  return {
    clock,
    sky,
    weather,
    preview,
    update,
    get revision() {
      return revision;
    },
    get time() {
      return time;
    },
  };
}
export type Environment = ReturnType<typeof environment>;
