import { DAY_NAMES } from "@/lib/logic";

export function ScheduleFields({ days, start, end }: { days: number[]; start: string; end: string }) {
  return (
    <>
      <fieldset>
        <legend>Work days</legend>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => (
          <label key={d} className="check">
            <input type="checkbox" name="days" value={d} defaultChecked={days.includes(d)} /> {DAY_NAMES[d]}
          </label>
        ))}
      </fieldset>
      <div className="row">
        <label>Opens <input type="time" name="start" required defaultValue={start.slice(0, 5)} /></label>
        <label>Closes <input type="time" name="end" required defaultValue={end.slice(0, 5)} /></label>
      </div>
    </>
  );
}
