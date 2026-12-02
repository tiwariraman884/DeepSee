const prune = jest.fn();

jest.doMock("../lib/retention", () => ({
  pruneExpiredReadings: prune,
}));

jest.doMock("../db/adapter", () => ({
  isPostgresEnabled: () => false,
  dbQuery: async () => [],
}));

jest.doMock("../db/outbox", () => ({}));

jest.doMock("../lib/pipeline/sensorConsumer", () => ({
  SensorConsumer: class {
    start() {}
    stop() {}
  },
}));

jest.doMock("../lib/pipeline/droneDispatcher", () => ({
  DroneDispatcher: class {
    start() {}
    stop() {}
  },
}));

jest.doMock("../lib/pipeline/inspectionSimulator", () => ({
  InspectionSimulator: class {
    start() {}
    stop() {}
  },
}));

jest.doMock("../lib/vision/pipeline", () => ({
  visionPipeline: {},
}));

const {
  initSensorPipeline,
  shutdownSensorPipelineAsync,
  shutdownSensorPipelineForTests,
} = require("../lib/sensorPipeline") as typeof import("../lib/sensorPipeline");

const emptyResult = {
  deleted: 0,
  batchesRun: 0,
  retentionDays: 90,
  hasMore: false,
};

beforeEach(() => {
  jest.useFakeTimers();
  prune.mockReset();
  prune.mockResolvedValue(emptyResult);
});

afterEach(async () => {
  await shutdownSensorPipelineAsync();
  jest.clearAllTimers();
  jest.useRealTimers();
});

test("shutdown before initial sweep cancels retention", async () => {
  initSensorPipeline();
  shutdownSensorPipelineForTests();

  await jest.advanceTimersByTimeAsync(120_000);

  expect(prune).not.toHaveBeenCalled();
});

test("restart schedules only one initial sweep", async () => {
  initSensorPipeline();

  await jest.advanceTimersByTimeAsync(30_000);

  shutdownSensorPipelineForTests();
  initSensorPipeline();

  await jest.advanceTimersByTimeAsync(30_000);
  expect(prune).not.toHaveBeenCalled();

  await jest.advanceTimersByTimeAsync(30_000);
  expect(prune).toHaveBeenCalledTimes(1);

  await shutdownSensorPipelineAsync();
  await jest.advanceTimersByTimeAsync(86_400_000);

  expect(prune).toHaveBeenCalledTimes(1);
});

test("async shutdown waits for active retention", async () => {
  let release!: () => void;

  prune.mockImplementationOnce(() => new Promise(resolve => {
    release = () => resolve(emptyResult);
  }));

  initSensorPipeline();

  await jest.advanceTimersByTimeAsync(60_000);
  expect(prune).toHaveBeenCalledTimes(1);

  let completed = false;
  const shutdown = shutdownSensorPipelineAsync().then(() => {
    completed = true;
  });

  try {
    await Promise.resolve();
    expect(completed).toBe(false);
  } finally {
    release();
    await shutdown;
  }

  expect(completed).toBe(true);
});
