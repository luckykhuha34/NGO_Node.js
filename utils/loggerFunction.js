"use strict";
const { createLogger, format, transports } = require("winston");
const { combine, timestamp, printf } = format;
require("winston-daily-rotate-file");

const logConfig = require("./loggerConfig.json");
const filepath = `${logConfig.filePathDirctory}/${logConfig.AppName}`;

const dailyRotateFileTransportinfo = (filename, level) =>
  new transports.DailyRotateFile({
    level: "debug",
    filename: `${filepath}/%DATE%/${filename}/${level}.log`,
    maxSize: logConfig.maxsize,
    zippedArchive: logConfig.zippedArchive,
    datePattern: logConfig.datePattern,
    json: true
  });

const buildLogger = (filename, level) => {
  try {
    return createLogger({
      level: logConfig.logLevel,
      silent: logConfig.logDisable,
      maxsize: logConfig.maxsize,
      exitOnError: false,
      format: combine(
        timestamp({
          format: logConfig.logDateTimeFormat,
          tz: logConfig.timeZone
        }),
        printf(info => `${info.timestamp} : | ${info.level} | ${JSON.stringify(info.message)} |`)
      ),

      transports: [dailyRotateFileTransportinfo(filename, level)]
    });
  } catch (err) {
    console.log(`Logger Error : {err}`);
  }
};

// Loggers are expensive to create (they open file streams), so build each
// level's logger once and reuse it instead of creating/closing it per call.
const loggers = {};

const getLogger = (level) => {
  if (!loggers[level]) {
    loggers[level] = buildLogger(level, level);
  }
  return loggers[level];
};

const loggerFunction = (level, message) => {
  try {
    // ALWAYS PRINT TO CONSOLE
    console.log(`[${level.toUpperCase()}] ${message}`);
    if (level === "info" && logConfig.infoDisable === false) {
      getLogger("info")?.info(message);
    } else if (level === "error" && logConfig.errorDisable === false) {
      getLogger("error")?.error(message);
    } else if (level === "debug" && logConfig.debugDisable === false) {
      getLogger("debug")?.debug(message);
    } else if (level === "warn" && logConfig.warnDisable === false) {
      getLogger("warn")?.warn(message);
    } else if (level === "admin" && logConfig.adminDisable === false) {
      getLogger("admin")?.info(message);
    }
  } catch (error) {
    console.log(`loggerFunction Error : {error.message}`);
  }
};

module.exports = loggerFunction; // is now a function
