/**
 * lib/webuntis/webuntisClient.js with the API layer (webuntisApiService) replaced by mocks:
 * class lookup, endpoint status handling and the bundle fetchBundle() returns.
 */
const assert = require("node:assert/strict");
const test = require("node:test");
const api = require("../lib/webuntis/webuntisApiService");
const WebUntisClient = require("../lib/webuntis/webuntisClient");

const START = new Date(2026, 8, 7);
const END = new Date(2026, 8, 11);
const NOW = new Date(2026, 8, 9, 10, 0);
const LESSON = { id: 1, date: 20260909, startTime: "07:55", endTime: "08:40" };
const TARGET = { school: "s", server: "x.webuntis.com", personId: 5, role: "STUDENT" };

function httpError(status) {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

function createLog() {
  const entries = [];
  const mmLog = (level, student, message) => entries.push({ level, student, message });
  return { entries, mmLog, has: (level, pattern) => entries.some((e) => e.level === level && pattern.test(e.message)) };
}

/** Endpoint status store with the interface the host passes in; `skip` lists endpoints to skip. */
function createApiStatus({ skip = [], statuses = {} } = {}) {
  const calls = { status: [], errors: [] };
  return {
    calls,
    shouldSkip: (_key, endpoint) => skip.includes(endpoint),
    recordError: (key, endpoint, err) => calls.errors.push([key, endpoint, err.status]),
    recordStatus: (key, endpoint, status) => calls.status.push([key, endpoint, status]),
    getStatuses: () => statuses,
    getRecords: () => ({ timetable: { status: 200 } }),
  };
}

function createAuthService(targets = [TARGET]) {
  const calls = { getAuth: [], qr: [], invalidated: [], schoolYear: [] };
  return {
    calls,
    getAuth: async (params) => {
      calls.getAuth.push(params);
      return { token: "t", schoolYearId: 1 };
    },
    getAuthFromQRCode: async (...args) => {
      calls.qr.push(args);
      return { token: "qr", schoolYearId: 1 };
    },
    invalidateCache: (...args) => {
      calls.invalidated.push(args);
      return true;
    },
    getSchoolYearIdForDate: async (...args) => {
      calls.schoolYear.push(args);
      return 42;
    },
    buildRestTargets: () => targets,
  };
}

function authCtx(authService, overrides = {}) {
  return {
    authService,
    cacheKey: "k",
    school: "s",
    server: "x.webuntis.com",
    username: "u",
    password: "p",
    ...overrides,
  };
}

/** Mocks every data endpoint with an empty 200 answer unless `answers` says otherwise. */
function mockEndpoints(t, answers = {}) {
  const mocks = {};
  for (const name of ["getTimetable", "getExams", "getHomework", "getAbsences", "getMessagesOfDay"]) {
    mocks[name] = t.mock.method(api, name, async (params) => {
      const answer = answers[name];
      const data = typeof answer === "function" ? await answer(params) : answer;
      return { data: data || [], status: 200 };
    }).mock;
  }
  return mocks;
}

function bundleRequest(authService, overrides = {}) {
  const range = { start: START, end: END, nextDays: 5, pastDays: 0 };
  return {
    authSession: {
      token: "t",
      cookieString: "c",
      school: "s",
      server: "x.webuntis.com",
      username: "u",
      password: "p",
      schoolYearId: 1,
      personId: 5,
      role: "STUDENT",
      appData: {},
    },
    student: { title: "Ada", studentId: 5 },
    credKey: "k",
    config: {},
    statusKey: "status",
    currentFetchWarnings: new Set(),
    plan: {
      authService,
      baseNow: NOW,
      dateRanges: { timetable: range, exams: range, homework: range, absences: range },
      fetchFlags: {
        fetchTimegrid: true,
        fetchTimetable: true,
        fetchExams: true,
        fetchHomeworks: true,
        fetchAbsences: true,
        fetchMessagesOfDay: true,
      },
      homeworkFilter: { pastDays: 1, nextDays: 2 },
      flagsCtx: {},
    },
    ...overrides,
  };
}

// --- One endpoint call -----------------------------------------------------------------------

test("a successful call returns the data and records the endpoint's status", async (t) => {
  const mocks = mockEndpoints(t, { getExams: [{ id: 9 }] });
  const apiStatus = createApiStatus();
  const client = new WebUntisClient({ apiStatus });

  const data = await client._getExamsViaRest(authCtx(createAuthService()), { statusKey: "a" }, {}, {}, START, END, 5);

  assert.deepEqual(data, [{ id: 9 }]);
  assert.deepEqual(apiStatus.calls.status, [["a", "exams", 200]]);
  const [params] = mocks.getExams.calls[0].arguments;
  assert.equal(params.server, "x.webuntis.com");
  assert.equal(params.personId, 5);
  assert.equal(params.rangeStart, START);
  assert.equal(params.rangeEnd, END);
});

test("a failed call records the error and passes it on", async (t) => {
  mockEndpoints(t, { getAbsences: () => Promise.reject(httpError(403)) });
  const apiStatus = createApiStatus();
  const client = new WebUntisClient({ apiStatus });

  await assert.rejects(
    client._getAbsencesViaRest(authCtx(createAuthService()), { statusKey: "a" }, {}, {}, START, END, 5),
    { status: 403 },
  );
  assert.deepEqual(apiStatus.calls.errors, [["a", "absences", 403]]);
  assert.deepEqual(apiStatus.calls.status, []);
});

test("an endpoint in backoff is not called and yields an empty result", async (t) => {
  const mocks = mockEndpoints(t);
  const client = new WebUntisClient({
    apiStatus: createApiStatus({ skip: ["homework"], statuses: { homework: 500 } }),
  });

  const data = await client._getHomeworkViaRest(
    authCtx(createAuthService()),
    { statusKey: "a" },
    {},
    {},
    START,
    END,
    5,
  );

  assert.deepEqual(data, []);
  assert.equal(mocks.getHomework.callCount(), 0);
});

test("an endpoint skipped after a 403 raises it again, quietly, so the warning stays visible", async (t) => {
  const mocks = mockEndpoints(t);
  const apiStatus = createApiStatus({ skip: ["exams"], statuses: { exams: 403 } });
  const client = new WebUntisClient({ apiStatus });

  await assert.rejects(
    client._getExamsViaRest(authCtx(createAuthService()), { statusKey: "a" }, {}, {}, START, END, 5),
    { status: 403, code: "ENDPOINT_UNAVAILABLE", quiet: true },
  );
  assert.equal(mocks.getExams.callCount(), 0);
  assert.deepEqual(apiStatus.calls.errors, [], "the retry window must not start again");
});

test("without an auth service no endpoint is called", async (t) => {
  const mocks = mockEndpoints(t);
  const client = new WebUntisClient();

  await assert.rejects(client._getMessagesOfDayViaRest(authCtx(null), {}, {}, {}, NOW), /AuthService not available/);
  assert.equal(mocks.getMessagesOfDay.callCount(), 0);
});

// --- Login of a call -------------------------------------------------------------------------

test("a call uses the school year of the fetch, not the one cached at login", async (t) => {
  const mocks = mockEndpoints(t);
  const authService = createAuthService();
  const client = new WebUntisClient();

  await client._getMessagesOfDayViaRest(authCtx(authService, { schoolYearId: 42 }), {}, {}, {}, NOW);
  const { authContext } = mocks.getMessagesOfDay.calls[0].arguments[0];

  assert.deepEqual(await authContext.getAuth(), { token: "t", schoolYearId: 42 });
  assert.equal(authService.calls.getAuth[0].password, "p");
  assert.equal(authService.calls.getAuth[0].options.cacheKey, "k");
});

test("a QR code account logs in with its QR code", async (t) => {
  const mocks = mockEndpoints(t);
  const authService = createAuthService();
  const client = new WebUntisClient();

  await client._getMessagesOfDayViaRest(authCtx(authService, { qrCodeUrl: "untis://x" }), {}, {}, {}, NOW);
  const { authContext } = mocks.getMessagesOfDay.calls[0].arguments[0];

  assert.equal((await authContext.getAuth()).token, "qr");
  assert.equal(authService.calls.qr[0][0], "untis://x");
  assert.equal(authService.calls.getAuth.length, 0);
});

test("an auth error drops only the token that failed and marks the fetch as refreshed", async (t) => {
  const mocks = mockEndpoints(t);
  const authService = createAuthService();
  const authRefreshTracker = { refreshed: false };
  const client = new WebUntisClient();

  await client._getMessagesOfDayViaRest(authCtx(authService), { authRefreshTracker }, {}, {}, NOW);
  mocks.getMessagesOfDay.calls[0].arguments[0].authContext.onAuthError({ token: "old" });

  assert.equal(authRefreshTracker.refreshed, true);
  assert.deepEqual(authService.calls.invalidated, [["k", { failedToken: "old" }]]);
});

test("answers are only shared between sessions when a reuse time is set", async (t) => {
  const mocks = mockEndpoints(t);
  const responseCache = {};
  const client = new WebUntisClient({ responseCache });
  const contexts = [authCtx(createAuthService()), { responseMaxAgeMs: 1000 }, {}, {}];

  await client._getMessagesOfDayViaRest(...contexts, NOW);
  await client._getMessagesOfDayViaRest(contexts[0], { responseMaxAgeMs: 0 }, {}, {}, NOW);

  const [shared, separate] = mocks.getMessagesOfDay.calls.map((call) => call.arguments[0].authContext.responseCache);
  assert.equal(shared.store, responseCache);
  assert.equal(shared.scope, "k");
  assert.equal(shared.maxAgeMs, 1000);
  assert.equal(separate, null);
});

// --- Class timetable -------------------------------------------------------------------------

const CLASS_7A = { id: 71, shortName: "7a", longName: "Klasse 7a" };
const CLASS_7B = { id: 72, shortName: "7b", longName: "Klasse 7b" };

function resolveClass(client, { className = null, role = "STUDENT", options = {}, auth = createAuthService() } = {}) {
  return client._resolveClassIdViaRest(authCtx(auth), {}, START, END, className, role, options);
}

test("a class is found by short or long name, whatever the case", async (t) => {
  t.mock.method(api, "getTimetableFilterClasses", async () => ({
    classes: [{ class: CLASS_7A }, { class: CLASS_7B }],
  }));

  assert.equal(await resolveClass(new WebUntisClient(), { className: "7B" }), 72);
  assert.equal(await resolveClass(new WebUntisClient(), { className: " klasse 7A " }), 71);
});

test("without a class name the preselected class wins, else the only one there is", async (t) => {
  const filter = t.mock.method(api, "getTimetableFilterClasses", async () => ({
    classes: [{ class: CLASS_7A }, { class: CLASS_7B }],
    preSelected: CLASS_7B,
  }));
  assert.equal(await resolveClass(new WebUntisClient()), 72);

  filter.mock.mockImplementation(async () => ({
    data: [
      { ...CLASS_7A, resourceType: "CLASS" },
      { id: 9, name: "R1", type: "ROOM" },
    ],
  }));
  assert.equal(await resolveClass(new WebUntisClient()), 71, "a room is no candidate");
});

test("an unclear or unknown class fails with the available names", async (t) => {
  const filter = t.mock.method(api, "getTimetableFilterClasses", async () => ({
    classes: [{ class: CLASS_7A }, { class: CLASS_7B }],
  }));
  await assert.rejects(resolveClass(new WebUntisClient()), /Multiple classes available: 7a, 7b/);
  await assert.rejects(resolveClass(new WebUntisClient(), { className: "9z" }), /"9z" not found\. Available: 7a, 7b/);

  filter.mock.mockImplementation(async () => Promise.reject(httpError(500)));
  await assert.rejects(resolveClass(new WebUntisClient()), /No accessible classes/);
});

test("a parent account gets the class its child is mapped to", async (t) => {
  const services = t.mock.method(api, "getClassServices", async () => ({
    data: [CLASS_7A, CLASS_7B],
    personKlasseMap: { 5: 72 },
  }));
  const filter = t.mock.method(api, "getTimetableFilterClasses", async () => null);

  const id = await resolveClass(new WebUntisClient(), { role: "legal guardian", options: { studentId: 5 } });

  assert.equal(id, 72);
  assert.equal(filter.mock.callCount(), 0);
  const [params] = services.mock.calls[0].arguments;
  assert.deepEqual([params.studentId, params.startDate, params.endDate], [5, "20260907", "20260911"]);
});

test("a class is looked up once and then taken from the cache, per class name", async (t) => {
  const filter = t.mock.method(api, "getTimetableFilterClasses", async () => ({
    classes: [{ class: CLASS_7A }, { class: CLASS_7B }],
  }));
  const client = new WebUntisClient();

  assert.equal(await resolveClass(client, { className: "7a" }), 71);
  assert.equal(await resolveClass(client, { className: "7a" }), 71);
  assert.equal(filter.mock.callCount(), 1);
  assert.equal(await resolveClass(client, { className: "7b" }), 72);
  assert.equal(filter.mock.callCount(), 2);
});

test("the class timetable is requested with the class that was found, a configured classId skips the lookup", async (t) => {
  const mocks = mockEndpoints(t);
  const filter = t.mock.method(api, "getTimetableFilterClasses", async () => ({ classes: [{ class: CLASS_7A }] }));
  const client = new WebUntisClient();
  const contexts = [authCtx(createAuthService()), {}, {}, {}];

  await client._getTimetableViaRest(...contexts, START, END, 5, { useClassTimetable: true });
  await client._getTimetableViaRest(...contexts, START, END, 5, { useClassTimetable: true, classId: 99 });
  await client._getTimetableViaRest(...contexts, START, END, 5);

  const params = mocks.getTimetable.calls.map((call) => call.arguments[0]);
  assert.deepEqual(
    params.map((p) => [p.useClassTimetable, p.classId]),
    [
      [true, 71],
      [true, 99],
      [false, undefined],
    ],
  );
  assert.equal(filter.mock.callCount(), 1);
});

// --- fetchBundle -----------------------------------------------------------------------------

test("fetchBundle returns the data of every endpoint", async (t) => {
  const mocks = mockEndpoints(t, {
    getTimetable: [LESSON],
    getExams: [{ id: 2 }],
    getHomework: [
      { id: 3, dueDate: 20260910 },
      { id: 4, dueDate: 20260930 },
    ],
    getAbsences: [{ id: 5 }],
    getMessagesOfDay: [{ id: 6 }],
  });
  const authService = createAuthService();
  const client = new WebUntisClient({ apiStatus: createApiStatus({ statuses: { timetable: 200 } }) });

  const bundle = await client.fetchBundle(bundleRequest(authService));

  assert.deepEqual(bundle.data.timetable, [LESSON]);
  assert.deepEqual(bundle.data.rawExams, [{ id: 2 }]);
  assert.deepEqual(bundle.data.hwResult, [{ id: 3, dueDate: 20260910 }], "homework outside the window is dropped");
  assert.deepEqual(bundle.data.rawAbsences, [{ id: 5 }]);
  assert.deepEqual(bundle.data.rawMessagesOfDay, [{ id: 6 }]);
  assert.equal(bundle.todayYmd, 20260909);
  assert.deepEqual(bundle.configWarnings, []);
  assert.deepEqual(bundle.apiStatus, { timetable: 200 });
  assert.deepEqual(bundle.apiRecords, { timetable: { status: 200 } });

  // The school year is resolved for the day of the fetch and used by every call.
  assert.equal(authService.calls.schoolYear[0][1], NOW);
  const { authContext } = mocks.getExams.calls[0].arguments[0];
  assert.equal((await authContext.getAuth()).schoolYearId, 42);
});

test("one failing endpoint leaves the others alone and adds a warning", async (t) => {
  mockEndpoints(t, {
    getTimetable: [LESSON],
    getExams: () => Promise.reject(httpError(403)),
    getAbsences: [{ id: 5 }],
  });
  const request = bundleRequest(createAuthService());

  const { data } = await new WebUntisClient().fetchBundle(request);

  assert.deepEqual(data.rawExams, []);
  assert.deepEqual(data.timetable, [LESSON]);
  assert.deepEqual(data.rawAbsences, [{ id: 5 }]);
  assert.equal(request.currentFetchWarnings.size, 1);
});

test("the time grid comes from the login data, else from the lessons", async (t) => {
  mockEndpoints(t, { getTimetable: [LESSON] });
  const request = bundleRequest(createAuthService());
  const units = [{ unitOfDay: 1, startTime: 800, endTime: 845 }];

  const derived = await new WebUntisClient().fetchBundle(request);
  assert.deepEqual(derived.data.grid, [{ name: "1", startTime: "07:55", endTime: "08:40" }]);

  request.authSession.appData = { currentSchoolYear: { timeGrid: { units } } };
  const official = await new WebUntisClient().fetchBundle(request);
  assert.deepEqual(official.data.grid, [{ name: "1", startTime: 800, endTime: 845 }]);
});

test("a holiday is active from its first to its last day", async (t) => {
  mockEndpoints(t);
  const active = async (startDate, endDate) => {
    const request = bundleRequest(createAuthService(), { compactHolidays: [{ name: "H", startDate, endDate }] });
    return (await new WebUntisClient().fetchBundle(request)).activeHoliday?.name ?? null;
  };

  assert.equal(await active(20260909, 20260912), "H");
  assert.equal(await active(20260901, 20260909), "H");
  assert.equal(await active(20260910, 20260912), null);
});

test("without a target nothing is fetched and the reason reaches the payload", async (t) => {
  const mocks = mockEndpoints(t);
  const parent = { username: "u", password: "p" };
  const children = { user: { students: [{ id: 5 }, { id: 6 }] } };
  const cases = [
    [{ username: "", password: "" }, {}, {}, /empty strings/],
    [{ username: "only" }, {}, {}, /credentials are incomplete/],
    [{}, {}, {}, /No credentials configured/],
    [{}, parent, children, /multiple linked children/],
    [{}, parent, {}, /studentId is missing/],
    [{ studentId: 5 }, parent, {}, /students is empty\/missing/],
    [{ qrcode: "untis://x" }, {}, {}, /Check authentication/],
  ];

  for (const [student, config, appData, expected] of cases) {
    const log = createLog();
    const request = bundleRequest(createAuthService([]), { student: { title: "Ada", ...student }, config });
    request.authSession.appData = appData;

    const { configWarnings, data } = await new WebUntisClient({ mmLog: log.mmLog }).fetchBundle(request);

    assert.equal(configWarnings.length, 1);
    assert.match(configWarnings[0], expected);
    assert.ok(log.has("warn", expected));
    assert.deepEqual(data.timetable, []);
  }
  for (const [name, mock] of Object.entries(mocks)) {
    assert.equal(mock.callCount(), 0, name);
  }
});

test("fetchBundle rejects an incomplete plan before any request", async (t) => {
  const mocks = mockEndpoints(t);
  for (const [field, value, expected] of [
    ["authService", undefined, /AuthService not provided/],
    ["fetchFlags", undefined, /fetchFlags must be provided/],
    ["dateRanges", undefined, /dateRanges must be provided/],
    ["baseNow", new Date("invalid"), /baseNow must be a valid Date/],
    ["flagsCtx", undefined, /flagsCtx must be provided/],
  ]) {
    const request = bundleRequest(createAuthService());
    request.plan[field] = value;
    await assert.rejects(new WebUntisClient().fetchBundle(request), expected);
  }
  assert.equal(mocks.getTimetable.callCount(), 0);
});
