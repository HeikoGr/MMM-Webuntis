"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { isOnLegacyBranch } = require("../lib/legacyBranch");

function moduleDir(t, { head, url }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "legacy-branch-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, ".git"));
  fs.writeFileSync(path.join(dir, ".git", "HEAD"), `${head}\n`);
  fs.writeFileSync(path.join(dir, ".git", "config"), `[remote "origin"]\n\turl = ${url}\n`);
  return dir;
}

const MASTER = "ref: refs/heads/master";

test("a clone on master is on the legacy branch, over https and ssh", (t) => {
  for (const url of [
    "https://github.com/HeikoGr/MMM-Webuntis",
    "https://github.com/heikogr/MMM-Webuntis.git",
    "git@github.com:HeikoGr/MMM-Webuntis.git",
  ]) {
    assert.equal(isOnLegacyBranch(moduleDir(t, { head: MASTER, url })), true, url);
  }
});

test("other branches, a detached HEAD, forks and folders without .git are not", (t) => {
  const url = "https://github.com/HeikoGr/MMM-Webuntis";
  for (const head of ["ref: refs/heads/main", "ref: refs/heads/develop", "0123456789abcdef"]) {
    assert.equal(isOnLegacyBranch(moduleDir(t, { head, url })), false, head);
  }
  assert.equal(isOnLegacyBranch(moduleDir(t, { head: MASTER, url: "https://github.com/someone/MMM-Webuntis" })), false);
  assert.equal(isOnLegacyBranch(path.join(os.tmpdir(), "does-not-exist")), false);
});
