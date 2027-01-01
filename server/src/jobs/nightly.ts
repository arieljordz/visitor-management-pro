// jobs/nightly.ts
// End-of-day clean-up, in each site's own time zone:
// - visitors still checked in from an earlier day are checked out (autoCheckedOut),
//   at the end of the day they checked in;
// - visits still expected from an earlier day become no-shows.
//
// It runs hourly rather than at one fixed time: each site's "earlier day" is computed from
// its own zone, so the first run after local midnight closes that site's day, a missed
// run is caught up by the next one, and running twice changes nothing.
import cron, { type ScheduledTask } from "node-cron";
import Site from "../models/Site.model";
import Visit from "../models/Visit.model";
import { env } from "../config/env";
import { beginWrite } from "../services/backup/state";
import { logger } from "../utils/logger";
import { dayRangeInZone, startOfDayInZone } from "../utils/timezone";

export interface NightlyResult {
  sites: number;
  autoCheckedOut: number;
  noShows: number;
}

/** One pass over every site. `now` is a parameter so tests can fix the clock. */
export const runNightly = async (now: Date = new Date()): Promise<NightlyResult> => {
  const result: NightlyResult = { sites: 0, autoCheckedOut: 0, noShows: 0 };
  const sites = await Site.find().select("timezone");

  for (const site of sites) {
    result.sites++;
    const todayStart = startOfDayInZone(now, site.timezone);

    // Each visit gets its own check-out time (the end of its day), so update one by one.
    // The status condition keeps a concurrent manual check-out from being overwritten.
    const stale = await Visit.find({ siteId: site._id, status: "checked_in", checkInAt: { $lt: todayStart } }).select(
      "checkInAt",
    );
    for (const visit of stale) {
      const { end } = dayRangeInZone(visit.checkInAt!, site.timezone);
      const res = await Visit.updateOne(
        { _id: visit._id, status: "checked_in" },
        { $set: { status: "checked_out", checkOutAt: end, checkedOutBy: null, autoCheckedOut: true } },
      );
      result.autoCheckedOut += res.modifiedCount;
    }

    const noShows = await Visit.updateMany(
      { siteId: site._id, status: "expected", expectedAt: { $lt: todayStart } },
      { $set: { status: "no_show" } },
    );
    result.noShows += noShows.modifiedCount;
  }
  return result;
};

let task: ScheduledTask | null = null;
let running = false;

const runLogged = async () => {
  if (running) return; // a slow run is still going; the next tick will catch up
  running = true;
  let end: (() => void) | undefined;
  try {
    end = await beginWrite(); // refused while a backup is being restored; the next hour catches up
    const r = await runNightly();
    if (r.autoCheckedOut || r.noShows) logger.info("Nightly job", { ...r });
  } catch (err) {
    logger.error("Nightly job failed", { message: (err as Error).message });
  } finally {
    end?.();
    running = false;
  }
};

/** Starts the hourly schedule (at :05) and runs once now. Never in tests. */
export const startJobs = () => {
  if (env.isTest || task) return;
  task = cron.schedule("5 * * * *", () => void runLogged());
  void runLogged();
};

export const stopJobs = () => {
  task?.stop();
  task = null;
};
