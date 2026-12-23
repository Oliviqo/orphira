const fs =
 require('fs');

const path =
 require('path');

const {
 app
} =
 require('electron');

const ROOT_DIRECTORY_NAME =
 'artist-info';

const INDEX_FILE_NAME =
 'index.json';

function normalizeKey(
 value
) {
 return String(
 value || ''
 )
 .normalize('NFKC')
 .trim()
 .toLowerCase();
}

function getDirectories() {
 const root =
 path.join(
 app.getPath(
 'userData'
 ),
 ROOT_DIRECTORY_NAME
 );

 return {
 root,
 indexPath:
 path.join(
 root,
 INDEX_FILE_NAME
 )
 };
}

function ensureDirectory() {
 const directories =
 getDirectories();

 try {
 if (
 !fs.existsSync(
 directories.root
 )
 ) {
 fs.mkdirSync(
 directories.root,
 {
 recursive: true
 }
 );
 }

 return directories;
 } catch (error) {
 return null;
 }
}

function readIndex() {
 const directories =
 ensureDirectory();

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
 return {};
 }
}

function writeIndex(
 index
) {
 const directories =
 ensureDirectory();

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

 return false;
 }
}

function createCacheKey(
 artistKey,
 language
) {
 const normalizedArtist =
 normalizeKey(
 artistKey
 );

 const normalizedLanguage =
 normalizeKey(
 language || 'en'
 );

 if (
 !normalizedArtist ||
 !normalizedLanguage
 ) {
 return '';
 }

 return `${normalizedArtist}::${normalizedLanguage}`;
}

function get(
 artistKey,
 language
) {
 const cacheKey =
 createCacheKey(
 artistKey,
 language
 );

 if (!cacheKey) {
 return null;
 }

 const index =
 readIndex();

 const entry =
 index[
 cacheKey
 ];

 if (
 !entry ||
 typeof entry !==
 'object' ||
 !entry.value ||
 typeof entry.value !==
 'object'
 ) {
 return null;
 }

 return entry.value;
}

function set(
 artistKey,
 language,
 value
) {
 const cacheKey =
 createCacheKey(
 artistKey,
 language
 );

 if (
 !cacheKey ||
 !value ||
 typeof value !==
 'object'
 ) {
 return false;
 }

 const index =
 readIndex();

 index[
 cacheKey
 ] = {
 savedAt:
 new Date().toISOString(),
 value
 };

 return writeIndex(
 index
 );
}

module.exports = {
 getDirectories,
 createCacheKey,
 get,
 set
};

