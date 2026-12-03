/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { clearScreenDown, moveCursor } from "node:readline";
import { stripVTControlCharacters } from "node:util";

import { describeRun } from "#lib/lifecycle/run";
import { isLiveTerminal } from "#lib/output/streams";
import { runStatus, runStatusSymbol } from "#lib/output/style";

import type {
  CamsClientError,
  LifecycleOperation,
  RunStatus,
} from "@aio-commerce-sdk/cams-client";
import type { OutputStream } from "#lib/output/log";
import type { Output } from "#lib/output/streams";

/** A step of a run. */
type RunStep = NonNullable<RunStatus["step"]>;

/** Prints the progress of a run while a command follows it. */
export type RunProgress = {
  /** Shows the run after a poll. */
  update: (run: RunStatus) => void;

  /**
   * Shows that a poll failed and is tried again: the failure, its number in a row and the limit.
   */
  retry: (error: CamsClientError, attempt: number, limit: number) => void;
};

/** How often the line progress prints a line while no step changes. */
const HEARTBEAT_MS = 30_000;

/** Every step of the tree under `step`, `step` first, with its depth. */
function flattenSteps(step: RunStep, depth = 0) {
  const steps: { depth: number; step: RunStep }[] = [
    { depth, step },
    ...step.children.flatMap((child) => flattenSteps(child, depth + 1)),
  ];

  return steps;
}

/** The step tree of a run, one line per step: indented by depth, with a symbol for its status. */
function renderStepTree(run: RunStatus) {
  return flattenSteps(run.step).map(
    ({ depth, step }) =>
      `${"  ".repeat(depth)}${runStatusSymbol(step.status)} ${step.meta.label || step.name}`,
  );
}

/** One line per step whose status changed since the previous poll, or that is new. */
function describeStepChanges(previous: RunStatus | undefined, next: RunStatus) {
  const before = new Map(
    previous
      ? flattenSteps(previous.step).map(({ step }) => [step.id, step.status])
      : [],
  );

  return flattenSteps(next.step)
    .filter(({ step }) => before.get(step.id) !== step.status)
    .map(
      ({ step }) =>
        `${step.meta.label || step.name}: ${runStatus(step.status)}`,
    );
}

/** The line about a failed poll that is tried again. */
function describeRetry(error: CamsClientError, attempt: number, limit: number) {
  const failure =
    error.status === undefined
      ? "CAMS did not answer"
      : `CAMS answered with HTTP ${error.status}`;

  return `${failure} (${attempt}/${limit}), trying again.`;
}

/** The line cut to `width` columns, without its styles when it is cut. */
function truncate(line: string, width: number) {
  const text = stripVTControlCharacters(line);
  return text.length > width ? text.slice(0, width) : line;
}

/**
 * Redraws the run and its step tree in place on every poll, with the time of the last check and
 * any retry in progress. For a terminal.
 */
function createLiveProgress(
  operation: LifecycleOperation,
  stream: OutputStream,
) {
  let run: RunStatus | undefined;
  let retryLine: string | undefined;
  let drawnLines = 0;

  const draw = () => {
    if (!run) {
      return;
    }

    const width = Math.max((stream.columns ?? 80) - 1, 20);
    const lines = [
      describeRun(operation, run),
      ...renderStepTree(run),
      retryLine ?? `Last checked at ${new Date().toTimeString().slice(0, 8)}.`,
    ].map((line) => truncate(line, width));

    moveCursor(stream, 0, -drawnLines);
    clearScreenDown(stream);
    stream.write(`${lines.join("\n")}\n`);
    drawnLines = lines.length;
  };

  return {
    retry: (error, attempt, limit) => {
      retryLine = describeRetry(error, attempt, limit);
      draw();
    },
    update: (next) => {
      run = next;
      retryLine = undefined;
      draw();
    },
  } satisfies RunProgress;
}

/**
 * Prints a line when the run or one of its steps changes status, each retry, and a heartbeat line
 * when nothing was printed for 30 seconds. For CI logs and the watcher's log file.
 *
 * @param operation - The operation of the run.
 * @param print - Prints one line.
 */
export function createLineProgress(
  operation: LifecycleOperation,
  print: (line: string) => void,
) {
  let run: RunStatus | undefined;
  let printedAt = Date.now();

  const printLines = (lines: string[]) => {
    for (const line of lines) {
      print(line);
    }

    if (lines.length > 0) {
      printedAt = Date.now();
    }
  };

  const heartbeat = () => {
    if (run && Date.now() - printedAt >= HEARTBEAT_MS) {
      printLines([
        `Still ${runStatus(run.status)}, last checked at ${new Date().toTimeString().slice(0, 8)}.`,
      ]);
    }
  };

  return {
    retry: (error, attempt, limit) => {
      printLines([describeRetry(error, attempt, limit)]);
    },
    update: (next) => {
      const lines = [
        ...(run?.status === next.status ? [] : [describeRun(operation, next)]),
        ...describeStepChanges(run, next),
      ];

      run = next;
      printLines(lines);
      heartbeat();
    },
  } satisfies RunProgress;
}

/**
 * Creates the progress of a followed run for people: redrawn in place on a terminal, line by line
 * in CI or when the output is not a terminal.
 *
 * @param operation - The operation of the run.
 * @param output - The command's output.
 */
export function createProgress(operation: LifecycleOperation, output: Output) {
  return isLiveTerminal(output)
    ? createLiveProgress(operation, output.stdout)
    : createLineProgress(operation, (line) => {
        output.log.message.tight(line);
      });
}
