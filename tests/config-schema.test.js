"use strict";

/*
 * config.schema.json states the same options and defaults as MMM-Webuntis.js and the plugin
 * backends. MagicMirror needs the module defaults before any file could be loaded, so they stay in
 * the code and this test keeps both in step.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { initializeBackendPluginHost } = require("../lib/pluginHostBackend");

const root = path.join(__dirname, "..");
const schema = require("../config.schema.json");

// Containers: their content is described per option, not as a default of the whole object.
const CONTAINERS = ["plugins", "lessons", "grid", "exams", "homework", "absences", "messagesofday"];
// Commented out in the module defaults, but real options.
const NO_DEFAULT = ["username", "password", "school", "server", "qrcode", "students"];

function moduleDefaults() {
  let definition = null;
  const context = { Module: { register: (_name, def) => (definition = def) } };
  vm.runInNewContext(fs.readFileSync(path.join(root, "MMM-Webuntis.js"), "utf8"), context);
  // Plain objects of this realm, so deepEqual compares values only.
  return JSON.parse(JSON.stringify(definition.defaults));
}

/** The defaults stated in `properties`, nested like the config object. */
function statedDefaults(properties = {}) {
  const stated = {};
  for (const [key, property] of Object.entries(properties)) {
    if ("default" in property) {
      stated[key] = property.default;
    } else if (property.properties) {
      const nested = statedDefaults(property.properties);
      if (Object.keys(nested).length > 0) stated[key] = nested;
    }
  }
  return stated;
}

test("the schema states the module's defaults", () => {
  const without = (object) => Object.fromEntries(Object.entries(object).filter(([key]) => !CONTAINERS.includes(key)));
  assert.deepEqual(statedDefaults(without(schema.properties)), without(moduleDefaults()));
});

test("the schema describes exactly the options the module knows", () => {
  assert.deepEqual(Object.keys(schema.properties).sort(), [...Object.keys(moduleDefaults()), ...NO_DEFAULT].sort());
});

test("the schema states the defaults of every bundled plugin", () => {
  const { plugins } = initializeBackendPluginHost({ moduleRoot: root });
  const described = schema.properties.plugins.properties;
  assert.deepEqual(Object.keys(described).sort(), plugins.map(({ id }) => id).sort());
  for (const { id, instance } of plugins) {
    assert.deepEqual(
      statedDefaults(described[id].properties.config.properties),
      { ...instance.getDefaultConfig() },
      id,
    );
  }
});
