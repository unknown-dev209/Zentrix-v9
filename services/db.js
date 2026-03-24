const fs = require("fs");
const path = require("path");

const DATA_DIR = path.join(__dirname, "../data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const fp = (col) => path.join(DATA_DIR, `${col}.json`);

const read = (col) => {
  if (!fs.existsSync(fp(col))) return [];
  try { return JSON.parse(fs.readFileSync(fp(col), "utf8")); } catch { return []; }
};

const write = (col, data) => {
  try { fs.writeFileSync(fp(col), JSON.stringify(data, null, 2), "utf8"); return true; }
  catch (e) { console.error(e); return false; }
};

const genId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

module.exports = {
  read, write, genId,
  findAll: (col) => read(col),
  findOne: (col, q) => read(col).find((i) => Object.keys(q).every((k) => i[k] === q[k])),
  findById: (col, id) => read(col).find((i) => i.id === id),
  insert: (col, item) => {
    const data = read(col);
    const n = { id: genId(), ...item, createdAt: new Date().toISOString() };
    data.push(n); write(col, data); return n;
  },
  update: (col, id, updates) => {
    const data = read(col);
    const idx = data.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    data[idx] = { ...data[idx], ...updates, updatedAt: new Date().toISOString() };
    write(col, data); return data[idx];
  },
  delete: (col, id) => {
    const data = read(col);
    const next = data.filter((i) => i.id !== id);
    write(col, next); return next.length < data.length;
  },
  pushToArray: (col, id, key, value) => {
    const data = read(col);
    const idx = data.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    if (!Array.isArray(data[idx][key])) data[idx][key] = [];
    if (!data[idx][key].includes(value)) data[idx][key].push(value);
    write(col, data); return data[idx];
  },
  removeFromArray: (col, id, key, value) => {
    const data = read(col);
    const idx = data.findIndex((i) => i.id === id);
    if (idx === -1) return null;
    data[idx][key] = (data[idx][key] || []).filter((v) => v !== value);
    write(col, data); return data[idx];
  },
  getPrivateMessages: (u1, u2) =>
    read("private_messages").filter(
      (m) => (m.senderId === u1 && m.receiverId === u2) || (m.senderId === u2 && m.receiverId === u1)
    ),
  insertPrivateMessage: (msg) => {
    const msgs = read("private_messages");
    const n = { id: genId(), ...msg, createdAt: new Date().toISOString() };
    msgs.push(n); write("private_messages", msgs); return n;
  },
  updateMessage: (id, updates) => {
    // Try both collections
    for (const col of ["private_messages", "messages"]) {
      const data = read(col);
      const idx = data.findIndex((i) => i.id === id);
      if (idx !== -1) {
        data[idx] = { ...data[idx], ...updates, updatedAt: new Date().toISOString() };
        write(col, data); return data[idx];
      }
    }
    return null;
  },
  searchUsers: (q) =>
    read("users")
      .filter((u) => u.username.toLowerCase().includes(q.toLowerCase()))
      .map(({ password, ...u }) => u),
};
