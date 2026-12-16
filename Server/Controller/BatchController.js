const BatchProcess = require("../Models/BatchProcess");
const BatchRun = require("../Models/BatchRun");
const { RUNNERS, nextRunTime } = require("../services/batchScheduler");

const toDto = (proc) => ({
  code: proc.code,
  name: proc.name,
  description: proc.description,
  cron: proc.cron,
  scheduleEnabled: proc.scheduleEnabled,
  running: proc.running,
  lastRunAt: proc.lastRunAt,
  lastRunFinishedAt: proc.lastRunFinishedAt,
  lastRunStatus: proc.lastRunStatus,
  lastRunSummary: proc.lastRunSummary,
  nextScheduledRun: nextRunTime(proc),
});

// GET /api/batches
exports.getBatchProcesses = async (req, res) => {
  try {
    const processes = await BatchProcess.find().sort({ name: 1 });
    res.json(processes.map(toDto));
  } catch (err) {
    res.status(500).json({ message: "Failed to load batch processes", error: err.message });
  }
};

// POST /api/batches/:code/run
exports.runBatch = async (req, res) => {
  try {
    const { code } = req.params;
    const runner = RUNNERS[code];
    if (!runner) return res.status(404).json({ message: "Unknown batch process" });

    const run = await runner("Manual");
    if (!run) return res.status(409).json({ message: "This batch process is already running" });

    res.status(202).json({ message: "Batch process started", runId: run._id });
  } catch (err) {
    res.status(500).json({ message: "Failed to start batch process", error: err.message });
  }
};

// POST /api/batches/:code/stop
exports.stopBatch = async (req, res) => {
  try {
    const proc = await BatchProcess.findOneAndUpdate(
      { code: req.params.code, running: true },
      { stopRequested: true },
      { new: true }
    );
    if (!proc) return res.status(409).json({ message: "This batch process is not running" });
    res.json({ message: "Stop requested" });
  } catch (err) {
    res.status(500).json({ message: "Failed to stop batch process", error: err.message });
  }
};

// POST /api/batches/:code/schedule   body: { enabled: boolean }
exports.setSchedule = async (req, res) => {
  try {
    const proc = await BatchProcess.findOneAndUpdate(
      { code: req.params.code },
      { scheduleEnabled: Boolean(req.body.enabled) },
      { new: true }
    );
    if (!proc) return res.status(404).json({ message: "Unknown batch process" });
    res.json(toDto(proc));
  } catch (err) {
    res.status(500).json({ message: "Failed to update schedule", error: err.message });
  }
};

// GET /api/batches/:code/history
exports.getBatchHistory = async (req, res) => {
  try {
    const runs = await BatchRun.find({ processCode: req.params.code }).sort({ startedAt: -1 }).limit(200);
    res.json(runs);
  } catch (err) {
    res.status(500).json({ message: "Failed to load batch history", error: err.message });
  }
};
