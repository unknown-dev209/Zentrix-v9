const multer = require("multer");
const path = require("path");
const fs = require("fs");
const db = require("../services/db");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const type = req.params.type || "media";
    const dir = path.join(__dirname, `../public/uploads/${type}`);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  const allowed = /jpeg|jpg|png|gif|webp|mp4|webm|ogg|mp3|wav|pdf|doc|docx/;
  const ok = allowed.test(path.extname(file.originalname).toLowerCase()) && allowed.test(file.mimetype);
  cb(ok ? null : new Error("File type not allowed"), ok);
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 50 * 1024 * 1024 } });

exports.uploadMiddleware = upload.single("file");

exports.uploadFile = (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ message: "No file uploaded" });
    const type = req.params.type || "media";
    const url = `/uploads/${type}/${req.file.filename}`;

    // If avatar, update user record
    if (type === "avatars") {
      db.update("users", req.user.id, { avatar: url });
    }

    res.json({ url, filename: req.file.filename, mimetype: req.file.mimetype, size: req.file.size });
  } catch (e) {
    res.status(500).json({ message: "Upload failed" });
  }
};
