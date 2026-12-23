const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const MARKER_FILE_NAME = 'pending-update-cleanup.json';
const CLEANUP_DELAY_MS = 10000;

function getMarkerPath() {
 return path.join(
 app.getPath('userData'),
 MARKER_FILE_NAME
 );
}

function getUpdaterCachePath() {
 return path.join(
 app.getPath('cache'),
 '..',
 `${app.getName()}-updater`
 );
}

function writePendingUpdate(
 version
) {
 if (
 !version ||
 typeof version !== 'string'
 ) {
 return false;
 }

 try {
 const markerPath =
 getMarkerPath();

 fs.writeFileSync(
 markerPath,
 JSON.stringify(
 {
 targetVersion: version
 },
 null,
 2
 ),
 'utf8'
 );

 return true;
 } catch (error) {
 return false;
 }
}

function readPendingUpdate() {
 const markerPath =
 getMarkerPath();

 try {
 if (
 !fs.existsSync(markerPath)
 ) {
 return null;
 }

 const raw =
 fs.readFileSync(
 markerPath,
 'utf8'
 );

 const parsed =
 JSON.parse(raw);

 if (
 !parsed ||
 typeof parsed.targetVersion !==
 'string'
 ) {
 return null;
 }

 return parsed;
 } catch (error) {
 return null;
 }
}

function removeMarker() {
 const markerPath =
 getMarkerPath();

 try {
 if (
 fs.existsSync(markerPath)
 ) {
 fs.unlinkSync(markerPath);
 }
 return true;
 } catch (error) {
 return false;
 }
}

function compareVersions(
 left,
 right
) {
 const leftParts =
 String(left)
 .replace(/^v/i, '')
 .split('.')
 .map(part =>
 parseInt(part, 10) || 0
 );

 const rightParts =
 String(right)
 .replace(/^v/i, '')
 .split('.')
 .map(part =>
 parseInt(part, 10) || 0
 );

 const length =
 Math.max(
 leftParts.length,
 rightParts.length
 );

 for (
 let index = 0;
 index < length;
 index += 1
 ) {
 const leftPart =
 leftParts[index] || 0;
 const rightPart =
 rightParts[index] || 0;

 if (leftPart > rightPart) {
 return 1;
 }

 if (leftPart < rightPart) {
 return -1;
 }
 }

 return 0;
}

function cleanupAfterSuccessfulUpdate(
 debugEngine
) {
 if (!app.isPackaged) {
 return;
 }

 const pending =
 readPendingUpdate();

 if (!pending) {
 return;
 }

 const currentVersion =
 app.getVersion();

 if (
 compareVersions(
 currentVersion,
 pending.targetVersion
 ) < 0
 ) {
 return;
 }

 setTimeout(() => {
 const cachePath =
 path.resolve(
 getUpdaterCachePath()
 );

 try {
 if (
 fs.existsSync(cachePath)
 ) {
 fs.rmSync(
 cachePath,
 {
 recursive: true,
 force: true
 }
 );
 }

 removeMarker();

 if (debugEngine) {
 debugEngine.addLog(
 'UPDATE',
 'info',
 `Кэш обновления очищен после успешного запуска Orphira ${currentVersion}.`
 );
 }
 } catch (error) {
 if (debugEngine) {
 debugEngine.addLog(
 'UPDATE',
 'warn',
 `Не удалось очистить кэш обновления: ${error?.message || String(error)}`
 );
 }
 }
 }, CLEANUP_DELAY_MS);
}

module.exports = {
 writePendingUpdate,
 cleanupAfterSuccessfulUpdate
};