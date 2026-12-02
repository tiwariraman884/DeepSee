
import { EventEmitter } from "events";

describe("REC-02 ML worker lifecycle", () => {
  let worker: typeof import("../lib/mlWorker").mlWorker;
  let spawn: jest.Mock;
  let children: any[];
  let oldUrl: string | undefined;
  let oldMlUrl: string | undefined;

  function makeChild() {
    const child: any = new EventEmitter();
    child.pid = 12345;
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.stdin = new EventEmitter();

    child.stdin.write = jest.fn();
    child.stdin.end = jest.fn();

    for (const stream of [child.stdin, child.stdout, child.stderr]) {
      stream.destroy = jest.fn();
    }

    child.unref = jest.fn();
    child.kill = jest.fn(() => {
      child.emit("exit", null, "SIGTERM");
      return true;
    });

    return child;
  }

  function ready(child: any) {
    child.stdout.emit(
      "data",
      Buffer.from(JSON.stringify({
        type: "ready",
        model: "mock"
      }) + "\n")
    );
  }

  beforeEach(() => {
    jest.resetModules();
    jest.useFakeTimers();

    oldUrl = process.env.ML_SERVICE_URL;
    oldMlUrl = process.env.ML_URL;
    delete process.env.ML_SERVICE_URL;
    delete process.env.ML_URL;

    children = [];

    spawn = jest.fn(() => {
      const child = makeChild();
      children.push(child);
      return child;
    });

    jest.doMock("child_process", () => ({
      ...jest.requireActual("child_process"),
      spawn
    }));

    worker = require("../lib/mlWorker").mlWorker;
  });

  afterEach(() => {
    worker?.stop();
    jest.clearAllTimers();
    jest.useRealTimers();
    jest.dontMock("child_process");

    if (oldUrl === undefined) delete process.env.ML_SERVICE_URL;
    else process.env.ML_SERVICE_URL = oldUrl;

    if (oldMlUrl === undefined) delete process.env.ML_URL;
    else process.env.ML_URL = oldMlUrl;
  });

  it("deduplicates concurrent startup", async () => {
    const first = worker.start();
    const second = worker.ensureStarted();

    expect(first).toBe(second);
    expect(spawn).toHaveBeenCalledTimes(1);

    ready(children[0]);
    await first;

    expect(worker.isReady()).toBe(true);
  });

  it("rejects startup immediately when the child exits", async () => {
    const started = worker.start();
    const rejected = expect(started).rejects.toThrow(/exited/);

    children[0].emit("exit", 1, null);

    await rejected;
    expect(worker.isReady()).toBe(false);
  });

  it("settles pending inference as an error on crash", async () => {
    const started = worker.start();
    ready(children[0]);
    await started;

    const pending = worker.predict({
      temperature: 20,
      ph: 8,
      salinity: 30,
      oxygen: 6,
      turbidity: 1
    });

    children[0].emit("exit", 1, null);

    await expect(pending).resolves.toMatchObject({
      status: "error",
      isAnomaly: false
    });
  });

  it("restarts once without duplicate spawning", async () => {
    const started = worker.start();
    ready(children[0]);
    await started;

    children[0].emit("exit", 1, null);
    jest.advanceTimersByTime(1000);

    const restart = worker.ensureStarted();

    expect(spawn).toHaveBeenCalledTimes(2);

    ready(children[1]);
    await restart;

    expect(worker.isReady()).toBe(true);
  });

  it("terminates a timed-out startup", async () => {
    const started = worker.start();
    const rejected = expect(started).rejects.toThrow(/Timeout/);

    jest.advanceTimersByTime(30000);

    await rejected;
    expect(children[0].kill).toHaveBeenCalled();
    expect(worker.isReady()).toBe(false);
  });

  it("does not restart after explicit shutdown", async () => {
    const started = worker.start();
    const rejected = expect(started).rejects.toThrow(/stopped/);

    worker.stop();
    await rejected;

    jest.advanceTimersByTime(60000);

    expect(spawn).toHaveBeenCalledTimes(1);
    expect(worker.isReady()).toBe(false);
  });
});
