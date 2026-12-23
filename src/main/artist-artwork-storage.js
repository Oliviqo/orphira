const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const {
 app,
 nativeImage
} = require('electron');
const debugEngine =
 require('./debug-engine');

const ROOT_DIRECTORY_NAME =
 'artist-artwork';
const DOWNLOADED_DIRECTORY_NAME =
 'downloaded';
const THUMBNAILS_DIRECTORY_NAME =
 'thumbnails';
const ARTWORK_THUMBNAIL_SIZE =
 384;
const INDEX_FILE_NAME =
 'index.json';

function ensureDirectory(
 directoryPath
) {
 if (
 !directoryPath ||
 typeof directoryPath !==
 'string'
 ) {
 return null;
 }

 try {
 if (
 !fs.existsSync(
 directoryPath
 )
 ) {
 fs.mkdirSync(
 directoryPath,
 {
 recursive: true
 }
 );
 }

 return directoryPath;
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'error',
 `Не удалось создать директорию artist artwork: ${error.message}`
 );

 return null;
 }
}

function getDirectories() {
 const userDataPath =
 app.getPath(
 'userData'
 );

 const root =
 path.join(
 userDataPath,
 ROOT_DIRECTORY_NAME
 );

 const downloaded =
 path.join(
 root,
 DOWNLOADED_DIRECTORY_NAME
 );

 const thumbnails =
 path.join(
 root,
 THUMBNAILS_DIRECTORY_NAME
 );

 const indexPath =
 path.join(
 root,
 INDEX_FILE_NAME
 );

 return {
 userDataPath,
 root,
 downloaded,
 thumbnails,
 indexPath
 };
}

function ensureDirectories() {
 const directories =
 getDirectories();

 if (
 !ensureDirectory(
 directories.root
 )
 ) {
 return null;
 }

 if (
 !ensureDirectory(
 directories.downloaded
 )
 ) {
 return null;
 }

 if (
 !ensureDirectory(
 directories.thumbnails
 )
 ) {
 return null;
 }

 return directories;
}

function normalizeArtistKey(
 value
) {
 return String(
 value || ''
 )
 .normalize(
 'NFKC'
 )
 .trim()
 .toLowerCase();
}

function readIndex() {
 const directories =
 ensureDirectories();

 if (!directories) {
 return {};
 }

 try {
 if (
 !fs.existsSync(
 directories.indexPath
 )
 ) {
 return {};
 }

 const content =
 fs.readFileSync(
 directories.indexPath,
 'utf-8'
 );

 const parsed =
 JSON.parse(
 content
 );

 if (
 !parsed ||
 typeof parsed !==
 'object' ||
 Array.isArray(
 parsed
 )
 ) {
 return {};
 }

 return parsed;
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Не удалось прочитать индекс artist artwork: ${error.message}`
 );

 return {};
 }
}

function writeIndex(
 index
) {
 const directories =
 ensureDirectories();

 if (!directories) {
 return false;
 }

 const temporaryPath =
 `${directories.indexPath}.tmp`;

 try {
 fs.writeFileSync(
 temporaryPath,
 JSON.stringify(
 index,
 null,
 2
 ),
 'utf-8'
 );

 if (
 process.platform ===
 'win32' &&
 fs.existsSync(
 directories.indexPath
 )
 ) {
 fs.unlinkSync(
 directories.indexPath
 );
 }

 fs.renameSync(
 temporaryPath,
 directories.indexPath
 );

 return true;
 } catch (error) {
 try {
 if (
 fs.existsSync(
 temporaryPath
 )
 ) {
 fs.unlinkSync(
 temporaryPath
 );
 }
 } catch (cleanupError) {}

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'error',
 `Не удалось сохранить индекс artist artwork: ${error.message}`
 );

 return false;
 }
}

function detectImageExtension(
 buffer,
 contentType
) {
 if (
 buffer?.length >= 12 &&
 buffer[0] === 0x89 &&
 buffer[1] === 0x50 &&
 buffer[2] === 0x4e &&
 buffer[3] === 0x47
 ) {
 return 'png';
 }

 if (
 buffer?.length >= 3 &&
 buffer[0] === 0xff &&
 buffer[1] === 0xd8 &&
 buffer[2] === 0xff
 ) {
 return 'jpg';
 }

 if (
 buffer?.length >= 12 &&
 buffer.toString(
 'ascii',
 0,
 4
 ) === 'RIFF' &&
 buffer.toString(
 'ascii',
 8,
 12
 ) === 'WEBP'
 ) {
 return 'webp';
 }

 const normalized =
 String(
 contentType || ''
 )
 .toLowerCase();

 if (
 normalized.includes(
 'image/png'
 )
 ) {
 return 'png';
 }

 if (
 normalized.includes(
 'image/jpeg'
 ) ||
 normalized.includes(
 'image/jpg'
 )
 ) {
 return 'jpg';
 }

 if (
 normalized.includes(
 'image/webp'
 )
 ) {
 return 'webp';
 }

 return null;
}

function createArtworkThumbnail(
 sourcePath,
 hash
) {
 if (
 !sourcePath ||
 !hash ||
 !fs.existsSync(
 sourcePath
 )
 ) {
 return null;
 }

 const directories =
 ensureDirectories();

 if (!directories) {
 return null;
 }

 const thumbnailPath =
 path.join(
 directories.thumbnails,
 `${hash}.jpg`
 );

 if (
 fs.existsSync(
 thumbnailPath
 )
 ) {
 return thumbnailPath;
 }

 try {
 const sourceImage =
 nativeImage.createFromPath(
 sourcePath
 );

 if (
 sourceImage.isEmpty()
 ) {
 return null;
 }

 const sourceSize =
 sourceImage.getSize();

 if (
 !sourceSize.width ||
 !sourceSize.height
 ) {
 return null;
 }

 const longestSide =
 Math.max(
 sourceSize.width,
 sourceSize.height
 );

 const scale =
 Math.min(
 1,
 ARTWORK_THUMBNAIL_SIZE /
 longestSide
 );

 const targetWidth =
 Math.max(
 1,
 Math.round(
 sourceSize.width *
 scale
 )
 );

 const targetHeight =
 Math.max(
 1,
 Math.round(
 sourceSize.height *
 scale
 )
 );

 const thumbnail =
 scale < 1
 ? sourceImage.resize({
 width:
 targetWidth,
 height:
 targetHeight,
 quality:
 'good'
 })
 : sourceImage;

 const jpegBuffer =
 thumbnail.toJPEG(
 88
 );

 if (
 !jpegBuffer ||
 jpegBuffer.length === 0
 ) {
 return null;
 }

 fs.writeFileSync(
 thumbnailPath,
 jpegBuffer
 );

 return thumbnailPath;
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Не удалось создать thumbnail artist artwork: ${error.message}`
 );

 return null;
 }
}

function saveArtworkBuffer(
 buffer,
 contentType
) {
 if (
 !Buffer.isBuffer(
 buffer
 ) ||
 buffer.length < 12
 ) {
 return null;
 }

 const extension =
 detectImageExtension(
 buffer,
 contentType
 );

 if (!extension) {
 return null;
 }

 const directories =
 ensureDirectories();

 if (!directories) {
 return null;
 }

 const hash =
 crypto
 .createHash(
 'sha256'
 )
 .update(
 buffer
 )
 .digest(
 'hex'
 );

 const filePath =
 path.join(
 directories.downloaded,
 `${hash}.${extension}`
 );

 try {
 if (
 !fs.existsSync(
 filePath
 )
 ) {
 fs.writeFileSync(
 filePath,
 buffer
 );
 }

 const thumbnailPath =
 createArtworkThumbnail(
 filePath,
 hash
 );

 return {
 filePath,
 thumbnailPath,
 hash,
 extension
 };
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'error',
 `Не удалось сохранить artist artwork: ${error.message}`
 );

 return null;
 }
}

function ensureArtworkThumbnail(
 entry
) {
 if (
 !entry ||
 !entry.filePath ||
 !fs.existsSync(
 entry.filePath
 )
 ) {
 return {
 entry,
 changed: false
 };
 }

 if (
 entry.thumbnailPath &&
 fs.existsSync(
 entry.thumbnailPath
 )
 ) {
 return {
 entry,
 changed: false
 };
 }

 let hash =
 String(
 entry.hash ||
 ''
 )
 .trim();

 if (!hash) {
 try {
 const sourceBuffer =
 fs.readFileSync(
 entry.filePath
 );

 hash =
 crypto
 .createHash(
 'sha256'
 )
 .update(
 sourceBuffer
 )
 .digest(
 'hex'
 );
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Не удалось вычислить hash существующего artist artwork: ${error.message}`
 );

 return {
 entry,
 changed: false
 };
 }
 }

 const thumbnailPath =
 createArtworkThumbnail(
 entry.filePath,
 hash
 );

 if (!thumbnailPath) {
 return {
 entry,
 changed: false
 };
 }

 return {
 entry: {
 ...entry,
 hash,
 thumbnailPath
 },
 changed: true
 };
}

function getArtwork(
 artistKey
) {
 const normalizedKey =
 normalizeArtistKey(
 artistKey
 );

 if (!normalizedKey) {
 return null;
 }

 const index =
 readIndex();

 const entry =
 index[
 normalizedKey
 ];

 if (
 !entry ||
 typeof entry !==
 'object'
 ) {
 return null;
 }

 if (
 !entry.filePath ||
 !fs.existsSync(
 entry.filePath
 )
 ) {
 return null;
 }

 const ensured =
 ensureArtworkThumbnail(
 entry
 );

 if (
 ensured.changed
 ) {
 index[
 normalizedKey
 ] =
 ensured.entry;

 writeIndex(
 index
 );
 }

 return ensured.entry;
}

function removeUnusedArtworkAsset(
 index,
 assetPath
) {
 if (!assetPath) {
 return;
 }

 const stillUsed =
 Object.values(
 index
 )
 .some(
 candidate =>
 candidate?.filePath ===
 assetPath ||
 candidate?.thumbnailPath ===
 assetPath
 );

 if (stillUsed) {
 return;
 }

 try {
 if (
 fs.existsSync(
 assetPath
 )
 ) {
 fs.unlinkSync(
 assetPath
 );
 }
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Не удалось удалить файл artist artwork: ${error.message}`
 );
 }
}

function setArtwork(
 artistKey,
 artwork
) {
 const normalizedKey =
 normalizeArtistKey(
 artistKey
 );

 if (
 !normalizedKey ||
 !artwork?.filePath
 ) {
 return null;
 }

 const index =
 readIndex();

 const previousEntry =
 index[
 normalizedKey
 ] ||
 null;

 const ensured =
 ensureArtworkThumbnail(
 artwork
 );

 const entry = {
 ...ensured.entry,
 artistKey:
 normalizedKey,
 savedAt:
 new Date()
 .toISOString()
 };

 index[
 normalizedKey
 ] =
 entry;

 if (
 !writeIndex(
 index
 )
 ) {
 return null;
 }

 if (
 previousEntry
 ) {
 if (
 previousEntry.filePath &&
 previousEntry.filePath !==
 entry.filePath
 ) {
 removeUnusedArtworkAsset(
 index,
 previousEntry.filePath
 );
 }

 if (
 previousEntry.thumbnailPath &&
 previousEntry.thumbnailPath !==
 entry.thumbnailPath
 ) {
 removeUnusedArtworkAsset(
 index,
 previousEntry.thumbnailPath
 );
 }
 }

 return entry;
}

function getAllArtwork() {
 const index =
 readIndex();

 const result = {};
 let changed = false;

 Object.entries(
 index
 )
 .forEach(
 ([artistKey, entry]) => {
 if (
 !entry?.filePath ||
 !fs.existsSync(
 entry.filePath
 )
 ) {
 delete index[
 artistKey
 ];
 changed = true;
 return;
 }

 const ensured =
 ensureArtworkThumbnail(
 entry
 );

 if (
 ensured.changed
 ) {
 index[
 artistKey
 ] =
 ensured.entry;
 changed = true;
 }

 result[
 artistKey
 ] =
 ensured.entry;
 }
 );

 if (changed) {
 writeIndex(
 index
 );
 }

 return result;
}

function removeArtwork(
 artistKey
) {
 const normalizedKey =
 normalizeArtistKey(
 artistKey
 );

 if (!normalizedKey) {
 return {
 success: false,
 removed: false
 };
 }

 const index =
 readIndex();

 const entry =
 index[
 normalizedKey
 ];

 if (!entry) {
 return {
 success: true,
 removed: false
 };
 }

 delete index[
 normalizedKey
 ];

 if (
 !writeIndex(
 index
 )
 ) {
 return {
 success: false,
 removed: false
 };
 }

 removeUnusedArtworkAsset(
 index,
 entry.filePath
 );

 removeUnusedArtworkAsset(
 index,
 entry.thumbnailPath
 );

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'info',
 `Скачанное artist artwork удалено: ${normalizedKey}.`
 );

 return {
 success: true,
 removed: true,
 artistKey:
 normalizedKey
 };
}

module.exports = {
 getDirectories,
 ensureDirectories,
 normalizeArtistKey,
 detectImageExtension,
 createArtworkThumbnail,
 saveArtworkBuffer,
 getArtwork,
 setArtwork,
 getAllArtwork,
 removeArtwork
};