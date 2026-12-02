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

import {
  box as clackBox,
  confirm as clackConfirm,
  multiselect as clackMultiselect,
  note as clackNote,
  select as clackSelect,
  spinner as clackSpinner,
  text as clackText,
} from "@clack/prompts";

import { resetLogSpacing } from "#output/log";

import type { SpinnerOptions } from "@clack/prompts";

/** A clack function that draws, which first tells `log` that something else draws, so its next message gets clack's spacing. */
function drawing<Args extends unknown[], Result>(
  draw: (...args: Args) => Result,
) {
  return (...args: Args) => {
    resetLogSpacing();

    return draw(...args);
  };
}

/** clack's box, which tells `log` that something else draws. */
export const box = drawing(clackBox);

/** clack's confirm prompt, which tells `log` that something else draws. */
export const confirm = drawing(clackConfirm);

/** clack's multiselect prompt, which tells `log` that something else draws. */
export const multiselect = drawing(clackMultiselect);

/** clack's note, which tells `log` that something else draws. */
export const note = drawing(clackNote);

/** clack's select prompt, which tells `log` that something else draws. */
export const select = drawing(clackSelect);

/** clack's text prompt, which tells `log` that something else draws. */
export const text = drawing(clackText);

/** clack's spinner, whose start, stop and error each tell `log` that something else draws. */
export function spinner(options?: SpinnerOptions) {
  const progress = clackSpinner(options);

  return {
    error: drawing(progress.error),
    start: drawing(progress.start),
    stop: drawing(progress.stop),
  };
}
