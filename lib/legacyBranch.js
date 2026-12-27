"use strict";

/*
 * The default branch was renamed from "master" to "main". A workflow still moves "master" along with
 * every release (.github/workflows/sync-legacy-branch.yml), so old installations keep updating, but
 * they should switch. This finds out whether this installation is one of them. It only reads files:
 * no git process, no network.
 */
const fs = require("node:fs");
const path = require("node:path");

const SWITCH_COMMAND = "git remote set-branches origin main && git fetch origin && git switch main";

/**
 * @param {string} moduleDir - The module's folder
 * @returns {boolean} Whether it is a clone of HeikoGr/<module> with "master" checked out. False for
 *   forks, ZIP downloads, submodules and anything unreadable.
 */
function isOnLegacyBranch(moduleDir) {
  try {
    const gitDir = path.join(moduleDir, ".git");
    if (fs.readFileSync(path.join(gitDir, "HEAD"), "utf8").trim() !== "ref: refs/heads/master") {
      return false;
    }
    return /^\s*url\s*=.*github\.com[:/]HeikoGr\/MMM-Webuntis(\.git)?\/?\s*$/im.test(
      fs.readFileSync(path.join(gitDir, "config"), "utf8"),
    );
  } catch {
    return false;
  }
}

module.exports = { SWITCH_COMMAND, isOnLegacyBranch };
