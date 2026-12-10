// node:sqlite driver. Async surface so the same app code can run on D1 later.
const { DatabaseSync } = require('node:sqlite');

function createNodeDb(file) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  const cache = new Map();
  const prep = (sql) => {
    let st = cache.get(sql);
    if (!st) { st = db.prepare(sql); cache.set(sql, st); }
    return st;
  };
  return {
    async exec(sql) { db.exec(sql); },
    async run(sql, params = []) { return prep(sql).run(...params); },
    async get(sql, params = []) { return prep(sql).get(...params) || null; },
    async all(sql, params = []) { return prep(sql).all(...params); },
    close() { db.close(); },
  };
}

module.exports = { createNodeDb };
