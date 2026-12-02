import { renameSync, writeFileSync } from "node:fs";

// Stands in for the plugin's binary as the detached watcher: it writes the arguments and the
// environment it got to the file that WATCHER_RECORD names, then exits.
const record = process.env.WATCHER_RECORD;
const launch = { args: process.argv.slice(2), env: process.env };

writeFileSync(`${record}.tmp`, JSON.stringify(launch));
renameSync(`${record}.tmp`, record);
