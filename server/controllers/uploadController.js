"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.handleChunkUpload = handleChunkUpload;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const crypto_1 = __importDefault(require("crypto"));
const auditLogger_1 = require("../middleware/auditLogger");
const UPLOADS_DIR = path_1.default.resolve(process.cwd(), 'uploads');
if (!fs_1.default.existsSync(UPLOADS_DIR)) {
    fs_1.default.mkdirSync(UPLOADS_DIR, { recursive: true });
}
async function handleChunkUpload(req, res) {
    const { uploadId, chunkIndex, totalChunks, fileName, fileTotalSize, sha256, chunkBase64 } = req.body;
    const user = req.user;
    if (!uploadId || chunkIndex === undefined || !totalChunks || !fileName || !chunkBase64) {
        return res.status(400).json({ error: 'Missing required chunk upload parameters' });
    }
    const tempDir = path_1.default.resolve(UPLOADS_DIR, `temp_${uploadId}`);
    if (!fs_1.default.existsSync(tempDir)) {
        fs_1.default.mkdirSync(tempDir, { recursive: true });
    }
    // Write chunk to temp folder
    const chunkBuffer = Buffer.from(chunkBase64, 'base64');
    const chunkPath = path_1.default.resolve(tempDir, `chunk_${chunkIndex}`);
    fs_1.default.writeFileSync(chunkPath, chunkBuffer);
    // Check if all chunks have arrived
    const existingChunks = fs_1.default.readdirSync(tempDir).filter((f) => f.startsWith('chunk_'));
    if (existingChunks.length === totalChunks) {
        // All chunks received, assemble final file
        const safeName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        const finalFilePath = path_1.default.resolve(UPLOADS_DIR, safeName);
        const writeStream = fs_1.default.createWriteStream(finalFilePath);
        for (let i = 0; i < totalChunks; i++) {
            const partPath = path_1.default.resolve(tempDir, `chunk_${i}`);
            const partBuffer = fs_1.default.readFileSync(partPath);
            writeStream.write(partBuffer);
        }
        writeStream.end();
        // Wait for writeStream finish
        await new Promise((resolve, reject) => {
            writeStream.on('finish', () => resolve(true));
            writeStream.on('error', (err) => reject(err));
        });
        // Verify SHA-256 hash
        const assembledBuffer = fs_1.default.readFileSync(finalFilePath);
        const calculatedHash = crypto_1.default.createHash('sha256').update(assembledBuffer).digest('hex');
        if (sha256 && sha256.toLowerCase() !== calculatedHash.toLowerCase()) {
            // Corrupted upload
            fs_1.default.unlinkSync(finalFilePath);
            cleanupTempDir(tempDir);
            (0, auditLogger_1.logActivity)(user, 'CHUNK_UPLOAD_CORRUPTED', { uploadId, fileName, calculatedHash, expectedHash: sha256 }, req.ip, 'HIGH');
            return res.status(422).json({ error: 'Mã băm SHA-256 không khớp, tệp tải lên có thể đã bị lỗi đường truyền' });
        }
        // Clean temp folder
        cleanupTempDir(tempDir);
        const fileMeta = {
            name: fileName,
            size: assembledBuffer.length,
            path: finalFilePath,
            sha256: calculatedHash,
            url: `/uploads/${safeName}`,
        };
        (0, auditLogger_1.logActivity)(user, 'CHUNK_UPLOAD_COMPLETED', { uploadId, fileName, size: fileMeta.size, sha256: calculatedHash }, req.ip, 'LOW');
        return res.json({
            completed: true,
            progress: 100,
            file: fileMeta,
        });
    }
    return res.json({
        completed: false,
        receivedChunk: chunkIndex,
        totalChunks,
        progress: Math.round(((chunkIndex + 1) / totalChunks) * 100),
    });
}
function cleanupTempDir(dirPath) {
    try {
        if (fs_1.default.existsSync(dirPath)) {
            const files = fs_1.default.readdirSync(dirPath);
            for (const file of files) {
                fs_1.default.unlinkSync(path_1.default.resolve(dirPath, file));
            }
            fs_1.default.rmdirSync(dirPath);
        }
    }
    catch (err) {
        console.warn('[UploadController] Error cleaning up temp chunk dir:', err);
    }
}
