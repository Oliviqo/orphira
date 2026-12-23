const {
 net
} = require('electron');

const debugEngine =
 require('./debug-engine');

const {
 getUserAgent
} = require('./app-identity');

const artistArtworkStorage =
 require('./artist-artwork-storage');

const REQUEST_TIMEOUT_MS =
 15000;

const IMAGE_DOWNLOAD_TIMEOUT_MS =
 30000;

const MUSICBRAINZ_INTERVAL_MS =
 1150;

const WIKIDATA_INTERVAL_MS =
 180;

const COMMONS_INTERVAL_MS =
 120;

const MAX_TRANSIENT_RETRIES =
 2;

const COMMONS_CATEGORY_DEPTH =
 2;

const COMMONS_MAX_DISCOVERED_FILES =
 200;

const COMMONS_MAX_CANDIDATES =
 85;

const COMMONS_METADATA_BATCH_SIZE =
 40;

const COMMONS_MAX_SUBCATEGORIES =
 40;

const IDENTITY_CACHE_MAX =
 300;

const IDENTITY_CACHE_TTL_MS =
 6 * 60 * 60 * 1000;

const CANDIDATE_CACHE_TTL_MS =
 15 * 60 * 1000;

const JSON_HEADERS = {
 'User-Agent':
 getUserAgent(),
 'Accept':
 'application/json'
};

const IMAGE_HEADERS = {
 'User-Agent':
 getUserAgent(),
 'Accept':
 'image/*'
};

const providerSchedulers = {
 musicbrainz: {
 lastRequestTime: 0,
 interval:
 MUSICBRAINZ_INTERVAL_MS,
 queue:
 Promise.resolve()
 },
 wikidata: {
 lastRequestTime: 0,
 interval:
 WIKIDATA_INTERVAL_MS,
 queue:
 Promise.resolve()
 },
 commons: {
 lastRequestTime: 0,
 interval:
 COMMONS_INTERVAL_MS,
 queue:
 Promise.resolve()
 }
};

const identityCache =
 new Map();

const candidateCache =
 new Map();

function sleep(
 milliseconds
) {
 return new Promise(
 resolve => {
 setTimeout(
 resolve,
 milliseconds
 );
 }
 );
}

function normalizeText(
 value
) {
 return String(
 value || ''
 )
 .normalize('NFKC')
 .trim()
 .toLowerCase()
 .replace(
 /[‒–—―]/g,
 '-'
 )
 .replace(
 /\s+/g,
 ' '
 );
}

function normalizeFileTitle(
 value
) {
 return String(
 value || ''
 )
 .normalize('NFKC')
 .replace(
 /_/g,
 ' '
 )
 .trim()
 .toLowerCase();
}

function normalizeCategoryTitle(
 value
) {
 const raw =
 String(
 value || ''
 )
 .normalize('NFKC')
 .replace(
 /^Category:/i,
 ''
 )
 .replace(
 /_/g,
 ' '
 )
 .trim();

 return raw;
}

function getArtistInput(
 artistInput
) {
 const artistName =
 String(
 artistInput?.name ||
 artistInput ||
 ''
 )
 .trim();

 const artistKey =
 String(
 artistInput?.id ||
 artistName
 )
 .trim();

 return {
 artistName,
 artistKey
 };
}

function trimCache(
 cache,
 maximum
) {
 while (
 cache.size >
 maximum
 ) {
 const oldestKey =
 cache.keys()
 .next()
 .value;

 if (
 oldestKey ===
 undefined
 ) {
 return;
 }

 cache.delete(
 oldestKey
 );
 }
}

function getCachedValue(
 cache,
 key,
 ttl
) {
 if (
 !key ||
 !cache.has(
 key
 )
 ) {
 return null;
 }

 const entry =
 cache.get(
 key
 );

 if (
 !entry ||
 Date.now() -
 Number(entry.savedAt || 0) >
 ttl
 ) {
 cache.delete(
 key
 );

 return null;
 }

 return entry.value ||
 null;
}

function setCachedValue(
 cache,
 key,
 value,
 maximum
) {
 if (
 !key ||
 !value
 ) {
 return;
 }

 cache.delete(
 key
 );

 cache.set(
 key,
 {
 savedAt:
 Date.now(),
 value
 }
 );

 trimCache(
 cache,
 maximum
 );
}

function scheduleProviderRequest(
 provider,
 requestFn
) {
 const scheduler =
 providerSchedulers[
 provider
 ] ||
 providerSchedulers.commons;

 const scheduled =
 scheduler.queue
 .catch(
 () => null
 )
 .then(
 async () => {
 const elapsed =
 Date.now() -
 scheduler.lastRequestTime;

 if (
 elapsed <
 scheduler.interval
 ) {
 await sleep(
 scheduler.interval -
 elapsed
 );
 }

 scheduler.lastRequestTime =
 Date.now();

 return requestFn();
 }
 );

 scheduler.queue =
 scheduled.catch(
 () => null
 );

 return scheduled;
}

function getRetryAfterMs(
 response,
 attempt
) {
 const raw =
 response?.headers?.get(
 'retry-after'
 );

 if (raw) {
 const seconds =
 Number(raw);

 if (
 Number.isFinite(
 seconds
 ) &&
 seconds >= 0
 ) {
 return Math.min(
 seconds * 1000,
 30000
 );
 }

 const date =
 Date.parse(
 raw
 );

 if (
 Number.isFinite(
 date
 )
 ) {
 return Math.min(
 Math.max(
 0,
 date - Date.now()
 ),
 30000
 );
 }
 }

 return Math.min(
 1500 *
 Math.pow(
 2,
 attempt
 ),
 8000
 );
}

async function fetchJson(
 url,
 options = {}
) {
 const provider =
 options.provider ||
 'commons';

 const retries =
 Number.isFinite(
 options.retries
 )
 ? options.retries
 : MAX_TRANSIENT_RETRIES;

 return scheduleProviderRequest(
 provider,
 async () => {
 for (
 let attempt = 0;
 attempt <= retries;
 attempt++
 ) {
 const controller =
 new AbortController();

 const timer =
 setTimeout(
 () =>
 controller.abort(),
 REQUEST_TIMEOUT_MS
 );

 try {
 const response =
 await net.fetch(
 url,
 {
 headers:
 JSON_HEADERS,
 signal:
 controller.signal,
 redirect:
 'follow'
 }
 );

 if (
 response.status ===
 429 ||
 response.status ===
 503
 ) {
 if (
 attempt <
 retries
 ) {
 const waitMs =
 getRetryAfterMs(
 response,
 attempt
 );

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `${provider} HTTP ${response.status}. Retry через ${waitMs}мс.`
 );

 await sleep(
 waitMs
 );

 continue;
 }

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `${provider} HTTP ${response.status}: ${url}`
 );

 return null;
 }

 if (!response.ok) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `${provider} HTTP ${response.status}: ${url}`
 );

 return null;
 }

 try {
 return await response.json();
 } catch (error) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `${provider} вернул некорректный JSON: ${error.message}`
 );

 return null;
 }
 } catch (error) {
 const message =
 error?.name ===
 'AbortError'
 ? 'request timeout'
 : (
 error?.message ||
 String(error)
 );

 if (
 attempt <
 retries
 ) {
 const waitMs =
 Math.min(
 1500 *
 Math.pow(
 2,
 attempt
 ),
 6000
 );

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `${provider} request failed: ${message}. Retry через ${waitMs}мс.`
 );

 await sleep(
 waitMs
 );

 continue;
 }

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `${provider} request failed: ${message}`
 );

 return null;
 } finally {
 clearTimeout(
 timer
 );
 }
 }

 return null;
 }
 );
}

function calculateArtistCandidateScore(
 candidate,
 expectedName
) {
 const target =
 normalizeText(
 expectedName
 );

 if (!target) {
 return -1;
 }

 const name =
 normalizeText(
 candidate?.name
 );

 const sortName =
 normalizeText(
 candidate?.[
 'sort-name'
 ]
 );

 const aliases =
 Array.isArray(
 candidate?.aliases
 )
 ? candidate.aliases
 : [];

 let identityScore = 0;

 if (
 name === target ||
 sortName === target
 ) {
 identityScore =
 1000;
 } else if (
 aliases.some(
 alias =>
 normalizeText(
 alias?.name
 ) === target
 )
 ) {
 identityScore =
 900;
 } else if (
 name &&
 (
 name.includes(
 target
 ) ||
 target.includes(
 name
 )
 )
 ) {
 identityScore =
 350;
 }

 const providerScore =
 Number(
 candidate?.score
 ) || 0;

 return (
 identityScore +
 providerScore
 );
}

async function resolveMusicBrainzArtist(
 artistName
) {
 const cleanName =
 String(
 artistName || ''
 )
 .trim();

 if (!cleanName) {
 return null;
 }

 const escapedName =
 cleanName.replace(
 /["\\]/g,
 ' '
 );

 const query =
 `artist:"${escapedName}"`;

 const url =
 `https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(query)}&fmt=json&limit=10`;

 const data =
 await fetchJson(
 url,
 {
 provider:
 'musicbrainz',
 retries: 1
 }
 );

 const artists =
 Array.isArray(
 data?.artists
 )
 ? data.artists
 : [];

 if (
 artists.length === 0
 ) {
 return null;
 }

 let best = null;
 let bestScore = -1;

 artists.forEach(
 candidate => {
 const score =
 calculateArtistCandidateScore(
 candidate,
 cleanName
 );

 if (
 score >
 bestScore
 ) {
 best =
 candidate;

 bestScore =
 score;
 }
 }
 );

 if (
 !best?.id ||
 bestScore < 450
 ) {
 return null;
 }

 return {
 id:
 best.id,
 name:
 String(
 best.name ||
 cleanName
 ).trim(),
 sortName:
 best['sort-name'] ||
 null,
 disambiguation:
 best.disambiguation ||
 null,
 type:
 best.type ||
 null,
 country:
 best.country ||
 null,
 score:
 bestScore
 };
}

async function resolveWikidataByMusicBrainzId(
 musicBrainzArtistId
) {
 if (!musicBrainzArtistId) {
 return null;
 }

 const sparql =
 `SELECT ?item WHERE { ?item wdt:P434 "${musicBrainzArtistId}". } LIMIT 1`;

 const url =
 `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}&format=json`;

 const data =
 await fetchJson(
 url,
 {
 provider:
 'wikidata',
 retries: 1
 }
 );

 const itemUrl =
 data?.results
 ?.bindings?.[0]
 ?.item?.value;

 const match =
 String(
 itemUrl || ''
 )
 .match(
 /\/(Q\d+)$/i
 );

 return match
 ? match[1]
 : null;
}

async function fetchWikidataEntity(
 wikidataEntityId
) {
 if (!wikidataEntityId) {
 return null;
 }

 const params =
 new URLSearchParams({
 action:
 'wbgetentities',
 ids:
 wikidataEntityId,
 props:
 'claims|labels|descriptions|aliases',
 languages:
 'en',
 format:
 'json',
 origin:
 '*'
 });

 const url =
 `https://www.wikidata.org/w/api.php?${params.toString()}`;

 const data =
 await fetchJson(
 url,
 {
 provider:
 'wikidata'
 }
 );

 return (
 data?.entities?.[
 wikidataEntityId
 ] ||
 null
 );
}

function getEntityClaimString(
 entity,
 propertyId
) {
 const claims =
 entity?.claims?.[
 propertyId
 ];

 if (
 !Array.isArray(
 claims
 )
 ) {
 return null;
 }

 for (
 const claim
 of claims
 ) {
 const value =
 claim?.mainsnak
 ?.datavalue
 ?.value;

 if (
 typeof value ===
 'string' &&
 value.trim()
 ) {
 return value.trim();
 }
 }

 return null;
}

async function resolveArtistArtworkIdentity(
 artistInput
) {
 const {
 artistName,
 artistKey
 } =
 getArtistInput(
 artistInput
 );

 if (
 !artistName ||
 !artistKey
 ) {
 return null;
 }

 const cacheKey =
 normalizeText(
 artistKey
 );

 const cached =
 getCachedValue(
 identityCache,
 cacheKey,
 IDENTITY_CACHE_TTL_MS
 );

 if (cached) {
 return cached;
 }

 const storedArtwork =
 artistArtworkStorage
 .getArtwork(
 artistKey
 );

 const storedMbid =
 storedArtwork
 ?.musicBrainz
 ?.artistId ||
 null;

 const storedWikidataId =
 storedArtwork
 ?.wikidata
 ?.entityId ||
 null;

 let musicBrainzArtist = null;

 if (storedMbid) {
 musicBrainzArtist = {
 artistId:
 storedMbid,
 id:
 storedMbid,
 name:
 storedArtwork
 ?.musicBrainz
 ?.name ||
 artistName,
 sortName:
 storedArtwork
 ?.musicBrainz
 ?.sortName ||
 null,
 disambiguation:
 storedArtwork
 ?.musicBrainz
 ?.disambiguation ||
 null,
 type:
 storedArtwork
 ?.musicBrainz
 ?.type ||
 null,
 country:
 storedArtwork
 ?.musicBrainz
 ?.country ||
 null
 };
 } else {
 musicBrainzArtist =
 await resolveMusicBrainzArtist(
 artistName
 );
 }

 if (
 !musicBrainzArtist?.id
 ) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Artist "${artistName}" не получил подтверждённый MusicBrainz Artist ID.`
 );

 return null;
 }

 let wikidataEntityId =
 storedWikidataId;

 if (!wikidataEntityId) {
 wikidataEntityId =
 await resolveWikidataByMusicBrainzId(
 musicBrainzArtist.id
 );
 }

 if (!wikidataEntityId) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'info',
 `Для MusicBrainz Artist ${musicBrainzArtist.id} не найдена Wikidata entity.`
 );

 return null;
 }

 const entity =
 await fetchWikidataEntity(
 wikidataEntityId
 );

 if (!entity) {
 return null;
 }

 const primaryImage =
 getEntityClaimString(
 entity,
 'P18'
 );

 const commonsCategory =
 getEntityClaimString(
 entity,
 'P373'
 );

 const identity = {
 artistName,
 artistKey,
 musicBrainzArtist,
 wikidataEntity: {
 id:
 wikidataEntityId,
 resolution:
 'musicbrainz-id'
 },
 entityMetadata: {
 label:
 entity?.labels?.en
 ?.value ||
 null,
 description:
 entity?.descriptions?.en
 ?.value ||
 null,
 aliases:
 Array.isArray(
 entity?.aliases?.en
 )
 ? entity.aliases.en
 .map(
 alias =>
 alias?.value
 )
 .filter(Boolean)
 : []
 },
 primaryImage,
 commonsCategory
 };

 setCachedValue(
 identityCache,
 cacheKey,
 identity,
 IDENTITY_CACHE_MAX
 );

 return identity;
}

function flattenExtMetadata(
 metadata
) {
 if (
 !metadata ||
 typeof metadata !==
 'object'
 ) {
 return {};
 }

 const result = {};

 Object.entries(
 metadata
 )
 .forEach(
 ([key, entry]) => {
 if (
 entry &&
 typeof entry ===
 'object' &&
 Object.prototype
 .hasOwnProperty.call(
 entry,
 'value'
 )
 ) {
 result[key] =
 entry.value;
 } else {
 result[key] =
 entry;
 }
 }
 );

 return result;
}

async function fetchCommonsCategoryPage(
 categoryName
) {
 const normalizedCategory =
 normalizeCategoryTitle(
 categoryName
 );

 if (!normalizedCategory) {
 return {
 files: [],
 categories: []
 };
 }

 const params =
 new URLSearchParams({
 action:
 'query',
 format:
 'json',
 list:
 'categorymembers',
 cmtitle:
 `Category:${normalizedCategory}`,
 cmnamespace:
 '6|14',
 cmtype:
 'file|subcat',
 cmlimit:
 '500',
 origin:
 '*'
 });

 const url =
 `https://commons.wikimedia.org/w/api.php?${params.toString()}`;

 const data =
 await fetchJson(
 url,
 {
 provider:
 'commons'
 }
 );

 const members =
 Array.isArray(
 data?.query
 ?.categorymembers
 )
 ? data.query
 .categorymembers
 : [];

 const files = [];

 const categories = [];

 members.forEach(
 member => {
 const title =
 String(
 member?.title ||
 ''
 ).trim();

 if (
 member?.ns === 6 &&
 title.toLowerCase()
 .startsWith(
 'file:'
 )
 ) {
 files.push(
 title
 );
 return;
 }

 if (
 member?.ns === 14 &&
 title.toLowerCase()
 .startsWith(
 'category:'
 )
 ) {
 categories.push(
 title
 );
 }
 }
 );

 return {
 files,
 categories
 };
}

async function collectCommonsFiles(
 rootCategory,
 primaryTitle
) {
 const files =
 new Map();

 if (primaryTitle) {
 files.set(
 normalizeFileTitle(
 primaryTitle
 ),
 primaryTitle
 );
 }

 if (!rootCategory) {
 return Array.from(
 files.values()
 );
 }

 const visitedCategories =
 new Set();

 let currentLevel = [
 `Category:${normalizeCategoryTitle(rootCategory)}`
 ];

 for (
 let depth = 0;
 depth <=
 COMMONS_CATEGORY_DEPTH;
 depth++
 ) {
 if (
 currentLevel.length ===
 0 ||
 files.size >=
 COMMONS_MAX_DISCOVERED_FILES
 ) {
 break;
 }

 const uniqueLevel =
 currentLevel
 .filter(
 category => {
 const normalized =
 normalizeText(
 category
 );

 if (
 !normalized ||
 visitedCategories.has(
 normalized
 )
 ) {
 return false;
 }

 visitedCategories.add(
 normalized
 );

 return true;
 }
 )
 .slice(
 0,
 COMMONS_MAX_SUBCATEGORIES
 );

 const pages =
 await Promise.all(
 uniqueLevel.map(
 category =>
 fetchCommonsCategoryPage(
 category
 )
 )
 );

 const nextLevel = [];

 pages.forEach(
 page => {
 page.files.forEach(
 fileTitle => {
 if (
 files.size >=
 COMMONS_MAX_DISCOVERED_FILES
 ) {
 return;
 }

 const normalized =
 normalizeFileTitle(
 fileTitle
 );

 if (
 !files.has(
 normalized
 )
 ) {
 files.set(
 normalized,
 fileTitle
 );
 }
 }
 );

 page.categories.forEach(
 category => {
 if (
 nextLevel.length <
 COMMONS_MAX_SUBCATEGORIES
 ) {
 nextLevel.push(
 category
 );
 }
 }
 );
 }
 );

 currentLevel =
 nextLevel;
 }

 return Array.from(
 files.values()
 );
}

function buildCommonsCandidate(
 page,
 info,
 primaryFileTitle
) {
 if (
 !page ||
 !info
 ) {
 return null;
 }

 const fileTitle =
 String(
 page.title ||
 ''
 ).trim();

 if (!fileTitle) {
 return null;
 }

 const mime =
 String(
 info.mime ||
 ''
 ).toLowerCase();

 if (
 !mime.startsWith(
 'image/'
 )
 ) {
 return null;
 }

 const extMetadata =
 flattenExtMetadata(
 info.extmetadata
 );

 const isPrimary =
 normalizeFileTitle(
 fileTitle
 ) ===
 normalizeFileTitle(
 primaryFileTitle
 );

 const width =
 Number(
 info.width
 ) || null;

 const height =
 Number(
 info.height
 ) || null;

 return {
 id:
 String(
 page.pageid ||
 info.sha1 ||
 fileTitle
 ),
 fileTitle,
 isPrimary,
 previewUrl:
 info.thumburl ||
 info.url ||
 null,
 originalUrl:
 info.url ||
 null,
 width,
 height,
 mime:
 info.mime ||
 null,
 sha1:
 info.sha1 ||
 null,
 pageUrl:
 info.descriptionurl ||
 `https://commons.wikimedia.org/wiki/${encodeURIComponent(fileTitle.replace(/ /g, '_'))}`,
 artist:
 extMetadata.Artist ||
 null,
 credit:
 extMetadata.Credit ||
 null,
 attribution:
 extMetadata.Attribution ||
 null,
 licenseShortName:
 extMetadata
 .LicenseShortName ||
 null,
 licenseUrl:
 extMetadata.LicenseUrl ||
 null,
 usageTerms:
 extMetadata.UsageTerms ||
 null,
 description:
 extMetadata
 .ImageDescription ||
 null
 };
}

async function fetchCommonsMetadataBatch(
 fileTitles,
 primaryFileTitle
) {
 if (
 !Array.isArray(
 fileTitles
 ) ||
 fileTitles.length ===
 0
 ) {
 return [];
 }

 const params =
 new URLSearchParams({
 action:
 'query',
 format:
 'json',
 prop:
 'imageinfo',
 titles:
 fileTitles.join('|'),
 iiprop:
 'url|mime|size|sha1|extmetadata',
 iiurlwidth:
 '320',
 origin:
 '*'
 });

 const url =
 `https://commons.wikimedia.org/w/api.php?${params.toString()}`;

 const data =
 await fetchJson(
 url,
 {
 provider:
 'commons'
 }
 );

 const pages =
 data?.query?.pages;

 if (
 !pages ||
 typeof pages !==
 'object'
 ) {
 return [];
 }

 return Object.values(
 pages
 )
 .map(
 page => {
 const info =
 Array.isArray(
 page?.imageinfo
 )
 ? page.imageinfo[0]
 : null;

 return buildCommonsCandidate(
 page,
 info,
 primaryFileTitle
 );
 }
 )
 .filter(
 candidate =>
 candidate?.previewUrl
 );
}

function calculateArtistAvatarScore(
 candidate
) {
 if (!candidate) {
 return -10000;
 }

 let score = 0;

 if (
 candidate.isPrimary
 ) {
 score += 10000;
 }

 const width =
 Number(
 candidate.width
 ) || 0;

 const height =
 Number(
 candidate.height
 ) || 0;

 if (
 width > 0 &&
 height > 0
 ) {
 const ratio =
 width / height;

 const squareDistance =
 Math.abs(
 1 - ratio
 );

 score +=
 Math.max(
 0,
 900 -
 squareDistance * 1100
 );

 if (
 ratio >= 0.72 &&
 ratio <= 1.15
 ) {
 score += 520;
 } else if (
 ratio >= 0.60 &&
 ratio < 0.72
 ) {
 score += 260;
 } else if (
 ratio > 1.15 &&
 ratio <= 1.38
 ) {
 score += 220;
 }

 if (
 ratio < 0.42
 ) {
 score -= 650;
 }

 if (
 ratio > 1.65
 ) {
 score -= 900;
 }

 if (
 ratio > 2.2
 ) {
 score -= 850;
 }

 const shortestSide =
 Math.min(
 width,
 height
 );

 if (
 shortestSide >= 1600
 ) {
 score += 260;
 } else if (
 shortestSide >= 1000
 ) {
 score += 220;
 } else if (
 shortestSide >= 700
 ) {
 score += 170;
 } else if (
 shortestSide >= 480
 ) {
 score += 110;
 } else if (
 shortestSide >= 300
 ) {
 score += 45;
 } else {
 score -= 300;
 }
 }

 const searchableText =
 [
 candidate.fileTitle,
 candidate.description,
 candidate.artist,
 candidate.credit,
 candidate.attribution
 ]
 .filter(Boolean)
 .join(' ')
 .normalize('NFKC')
 .replace(
 /_/g,
 ' '
 )
 .toLowerCase();

 const positiveSignals = [
 {
 pattern:
 /\bportrait\b/,
 score:
 650
 },
 {
 pattern:
 /\bheadshot\b/,
 score:
 750
 },
 {
 pattern:
 /\bhead shot\b/,
 score:
 750
 },
 {
 pattern:
 /\bpress photo\b/,
 score:
 520
 },
 {
 pattern:
 /\bpress photograph\b/,
 score:
 520
 },
 {
 pattern:
 /\bprofile photo\b/,
 score:
 480
 },
 {
 pattern:
 /\bpublicity photo\b/,
 score:
 420
 },
 {
 pattern:
 /\bpromotional photo\b/,
 score:
 360
 },
 {
 pattern:
 /\bclose[- ]?up\b/,
 score:
 380
 }
 ];

 const negativeSignals = [
 {
 pattern:
 /\bsignature\b/,
 score:
 1800
 },
 {
 pattern:
 /\bautograph\b/,
 score:
 1800
 },
 {
 pattern:
 /\blogo\b/,
 score:
 1700
 },
 {
 pattern:
 /\bwordmark\b/,
 score:
 1700
 },
 {
 pattern:
 /\bbanner\b/,
 score:
 1200
 },
 {
 pattern:
 /\bposter\b/,
 score:
 900
 },
 {
 pattern:
 /\balbum cover\b/,
 score:
 1400
 },
 {
 pattern:
 /\bcover art\b/,
 score:
 1400
 },
 {
 pattern:
 /\bsingle cover\b/,
 score:
 1400
 },
 {
 pattern:
 /\brecord cover\b/,
 score:
 1400
 },
 {
 pattern:
 /\bticket\b/,
 score:
 1000
 },
 {
 pattern:
 /\bgraffiti\b/,
 score:
 850
 },
 {
 pattern:
 /\bplaque\b/,
 score:
 850
 },
 {
 pattern:
 /\bgrave\b/,
 score:
 1200
 },
 {
 pattern:
 /\btomb\b/,
 score:
 1200
 },
 {
 pattern:
 /\bmemorial\b/,
 score:
 650
 },
 {
 pattern:
 /\bdrawing\b/,
 score:
 500
 },
 {
 pattern:
 /\billustration\b/,
 score:
 500
 },
 {
 pattern:
 /\bpainting\b/,
 score:
 450
 },
 {
 pattern:
 /\bscan\b/,
 score:
 400
 }
 ];

 positiveSignals.forEach(
 signal => {
 if (
 signal.pattern.test(
 searchableText
 )
 ) {
 score +=
 signal.score;
 }
 }
 );

 negativeSignals.forEach(
 signal => {
 if (
 signal.pattern.test(
 searchableText
 )
 ) {
 score -=
 signal.score;
 }
 }
 );

 return score;
}

async function fetchCommonsCandidatesMetadata(
 fileTitles,
 primaryFileTitle
) {
 const uniqueTitles =
 Array.from(
 new Map(
 fileTitles
 .map(
 title => [
 normalizeFileTitle(
 title
 ),
 String(
 title || ''
 ).trim()
 ]
 )
 .filter(
 ([key, title]) =>
 key &&
 title
 )
 )
 .values()
 );

 const primaryNormalized =
 normalizeFileTitle(
 primaryFileTitle
 );

 uniqueTitles.sort(
 (a, b) => {
 const aPrimary =
 normalizeFileTitle(
 a
 ) ===
 primaryNormalized;

 const bPrimary =
 normalizeFileTitle(
 b
 ) ===
 primaryNormalized;

 if (
 aPrimary !==
 bPrimary
 ) {
 return aPrimary
 ? -1
 : 1;
 }

 return 0;
 }
 );

 const limited =
 uniqueTitles.slice(
 0,
 COMMONS_MAX_CANDIDATES
 );

 const batches = [];

 for (
 let index = 0;
 index <
 limited.length;
 index +=
 COMMONS_METADATA_BATCH_SIZE
 ) {
 batches.push(
 limited.slice(
 index,
 index +
 COMMONS_METADATA_BATCH_SIZE
 )
 );
 }

 const results =
 await Promise.all(
 batches.map(
 batch =>
 fetchCommonsMetadataBatch(
 batch,
 primaryFileTitle
 )
 )
 );

 const candidates =
 results.flat();

 candidates.sort(
 (a, b) => {
 const scoreA =
 calculateArtistAvatarScore(
 a
 );

 const scoreB =
 calculateArtistAvatarScore(
 b
 );

 if (
 scoreA !==
 scoreB
 ) {
 return (
 scoreB -
 scoreA
 );
 }

 const shortestSideA =
 Math.min(
 Number(a.width) || 0,
 Number(a.height) || 0
 );

 const shortestSideB =
 Math.min(
 Number(b.width) || 0,
 Number(b.height) || 0
 );

 return (
 shortestSideB -
 shortestSideA
 );
 }
 );

 return candidates.slice(
 0,
 COMMONS_MAX_CANDIDATES
 );
}

async function resolveCommonsImage(
 fileTitle
) {
 if (!fileTitle) {
 return null;
 }

 const params =
 new URLSearchParams({
 action:
 'query',
 format:
 'json',
 prop:
 'imageinfo',
 titles:
 fileTitle,
 iiprop:
 'url|mime|size|sha1|extmetadata|canonicaltitle|metadata',
 origin:
 '*'
 });

 const url =
 `https://commons.wikimedia.org/w/api.php?${params.toString()}`;

 const data =
 await fetchJson(
 url,
 {
 provider:
 'commons'
 }
 );

 const pages =
 data?.query?.pages;

 if (
 !pages ||
 typeof pages !==
 'object'
 ) {
 return null;
 }

 const page =
 Object.values(
 pages
 )
 .find(
 candidate =>
 Array.isArray(
 candidate?.imageinfo
 ) &&
 candidate.imageinfo
 .length >
 0
 );

 const info =
 page?.imageinfo?.[0];

 if (!info) {
 return null;
 }

 const extMetadata =
 flattenExtMetadata(
 info.extmetadata
 );

 const rawMetadata =
 Array.isArray(
 info.metadata
 )
 ? info.metadata
 : [];

 const imageUrl =
 info.url ||
 null;

 if (!imageUrl) {
 return null;
 }

 const pageUrl =
 info.descriptionurl ||
 (
 page?.title
 ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, '_'))}`
 : null
 );

 return {
 imageUrl,
 metadata: {
 provider:
 'Wikimedia Commons',
 fileTitle:
 page?.title ||
 fileTitle,
 pageId:
 page?.pageid ||
 null,
 pageUrl,
 originalUrl:
 info.url ||
 null,
 mime:
 info.mime ||
 null,
 width:
 info.width ||
 null,
 height:
 info.height ||
 null,
 sha1:
 info.sha1 ||
 null,
 canonicalTitle:
 info.canonicaltitle ||
 null,
 artist:
 extMetadata.Artist ||
 null,
 credit:
 extMetadata.Credit ||
 null,
 attribution:
 extMetadata.Attribution ||
 null,
 licenseShortName:
 extMetadata.LicenseShortName ||
 null,
 licenseUrl:
 extMetadata.LicenseUrl ||
 null,
 license:
 extMetadata.License ||
 null,
 usageTerms:
 extMetadata.UsageTerms ||
 null,
 copyright:
 extMetadata.Copyrighted ||
 null,
 restrictions:
 extMetadata.Restrictions ||
 null,
 description:
 extMetadata.ImageDescription ||
 null,
 objectName:
 extMetadata.ObjectName ||
 null,
 dateTime:
 extMetadata.DateTime ||
 null,
 dateTimeOriginal:
 extMetadata.DateTimeOriginal ||
 null,
 categories:
 extMetadata.Categories ||
 null,
 extMetadata: {
 ...extMetadata
 },
 rawMetadata:
 rawMetadata.map(
 item => ({
 name:
 item?.name ||
 null,
 value:
 item?.value ??
 null
 })
 )
 }
 };
}

async function findArtistArtworkCandidates(
 artistInput
) {
 const {
 artistName,
 artistKey
 } =
 getArtistInput(
 artistInput
 );

 if (
 !artistName ||
 !artistKey
 ) {
 return {
 success: false,
 reason:
 'invalid-artist',
 candidates: []
 };
 }

 const cacheKey =
 normalizeText(
 artistKey
 );

 const cached =
 getCachedValue(
 candidateCache,
 cacheKey,
 CANDIDATE_CACHE_TTL_MS
 );

 if (cached) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'info',
 `Artist artwork candidates из memory cache: "${artistName}" (${cached.candidates.length}).`
 );

 return cached;
 }

 const startedAt =
 Date.now();

 const identity =
 await resolveArtistArtworkIdentity(
 artistInput
 );

 if (!identity) {
 return {
 success: false,
 reason:
 'artist-not-found',
 candidates: []
 };
 }

 const primaryTitle =
 identity.primaryImage
 ? `File:${identity.primaryImage}`
 : null;

 const fileTitles =
 await collectCommonsFiles(
 identity.commonsCategory,
 primaryTitle
 );

 if (
 fileTitles.length ===
 0
 ) {
 return {
 success: false,
 reason:
 'image-not-found',
 candidates: []
 };
 }

 const candidates =
 await fetchCommonsCandidatesMetadata(
 fileTitles,
 primaryTitle
 );

 if (
 candidates.length ===
 0
 ) {
 return {
 success: false,
 reason:
 'image-not-found',
 candidates: []
 };
 }

 const result = {
 success: true,
 artist: {
 name:
 identity.artistName,
 musicBrainzArtistId:
 identity.musicBrainzArtist.id,
 wikidataEntityId:
 identity.wikidataEntity.id,
 commonsCategory:
 identity.commonsCategory
 },
 candidates
 };

 setCachedValue(
 candidateCache,
 cacheKey,
 result,
 IDENTITY_CACHE_MAX
 );

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'success',
 `Artist artwork picker: ${candidates.length} вариантов для "${artistName}" за ${Date.now() - startedAt}мс.`,
 {
 discoveredFiles:
 fileTitles.length,
 commonsCategory:
 identity.commonsCategory,
 wikidataEntityId:
 identity.wikidataEntity.id
 }
 );

 return result;
}

async function downloadImage(
 imageUrl
) {
 if (!imageUrl) {
 return null;
 }

 const controller =
 new AbortController();

 const timer =
 setTimeout(
 () =>
 controller.abort(),
 IMAGE_DOWNLOAD_TIMEOUT_MS
 );

 try {
 const response =
 await net.fetch(
 imageUrl,
 {
 headers:
 IMAGE_HEADERS,
 signal:
 controller.signal,
 redirect:
 'follow'
 }
 );

 if (!response.ok) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Wikimedia image HTTP ${response.status}.`
 );

 return null;
 }

 const contentType =
 response.headers.get(
 'content-type'
 ) || '';

 const arrayBuffer =
 await response.arrayBuffer();

 return {
 buffer:
 Buffer.from(
 arrayBuffer
 ),
 contentType
 };
 } catch (error) {
 const message =
 error?.name ===
 'AbortError'
 ? 'download timeout'
 : (
 error?.message ||
 String(error)
 );

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Не удалось скачать Wikimedia artist artwork: ${message}`
 );

 return null;
 } finally {
 clearTimeout(
 timer
 );
 }
}

async function fetchArtistArtworkPreview(
 previewUrl
) {
 const rawUrl =
 String(
 previewUrl || ''
 )
 .trim();

 if (!rawUrl) {
 return {
 success: false,
 reason:
 'invalid-preview-url'
 };
 }

 let parsedUrl = null;

 try {
 parsedUrl =
 new URL(
 rawUrl
 );
 } catch (error) {
 return {
 success: false,
 reason:
 'invalid-preview-url'
 };
 }

 const hostname =
 String(
 parsedUrl.hostname || ''
 )
 .toLowerCase();

 const allowedHosts =
 new Set([
 'upload.wikimedia.org',
 'thumb.wikimedia.org',
 'commons.wikimedia.org'
 ]);

 if (
 parsedUrl.protocol !==
 'https:' ||
 !allowedHosts.has(
 hostname
 )
 ) {
 return {
 success: false,
 reason:
 'preview-host-not-allowed'
 };
 }

 return scheduleProviderRequest(
 'commons',
 async () => {
 for (
 let attempt = 0;
 attempt <=
 MAX_TRANSIENT_RETRIES;
 attempt++
 ) {
 const controller =
 new AbortController();

 const timer =
 setTimeout(
 () => {
 controller.abort();
 },
 IMAGE_DOWNLOAD_TIMEOUT_MS
 );

 try {
 const response =
 await net.fetch(
 rawUrl,
 {
 headers:
 IMAGE_HEADERS,
 signal:
 controller.signal,
 redirect:
 'follow'
 }
 );

 if (
 response.status === 429 ||
 response.status === 503
 ) {
 if (
 attempt <
 MAX_TRANSIENT_RETRIES
 ) {
 const waitMs =
 getRetryAfterMs(
 response,
 attempt
 );

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Wikimedia preview HTTP ${response.status}. Retry через ${waitMs}мс.`
 );

 await sleep(
 waitMs
 );

 continue;
 }

 return {
 success: false,
 reason:
 `preview-http-${response.status}`,
 status:
 response.status
 };
 }

 if (!response.ok) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Wikimedia preview HTTP ${response.status}: ${rawUrl}`
 );

 return {
 success: false,
 reason:
 `preview-http-${response.status}`,
 status:
 response.status
 };
 }

 const contentType =
 String(
 response.headers.get(
 'content-type'
 ) || ''
 )
 .split(';')[0]
 .trim()
 .toLowerCase();

 if (
 !contentType.startsWith(
 'image/'
 )
 ) {
 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Wikimedia preview вернул Content-Type "${contentType || 'unknown'}".`
 );

 return {
 success: false,
 reason:
 'invalid-preview-content',
 contentType
 };
 }

 const arrayBuffer =
 await response.arrayBuffer();

 const buffer =
 Buffer.from(
 arrayBuffer
 );

 if (
 buffer.length === 0
 ) {
 return {
 success: false,
 reason:
 'empty-preview'
 };
 }

 return {
 success: true,
 dataUrl:
 `data:${contentType};base64,${buffer.toString('base64')}`
 };
 } catch (error) {
 const message =
 error?.name ===
 'AbortError'
 ? 'preview timeout'
 : (
 error?.message ||
 String(error)
 );

 if (
 attempt <
 MAX_TRANSIENT_RETRIES
 ) {
 const waitMs =
 Math.min(
 1200 *
 Math.pow(
 2,
 attempt
 ),
 5000
 );

 await sleep(
 waitMs
 );

 continue;
 }

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'warn',
 `Wikimedia preview failed: ${message}`
 );

 return {
 success: false,
 reason:
 'preview-download-failed'
 };
 } finally {
 clearTimeout(
 timer
 );
 }
 }

 return {
 success: false,
 reason:
 'preview-download-failed'
 };
 }
 );
}

async function saveSelectedArtistArtwork(
 artistInput,
 fileTitle
) {
 const {
 artistKey
 } =
 getArtistInput(
 artistInput
 );

 const selectedTitle =
 String(
 fileTitle || ''
 )
 .trim();

 if (
 !artistKey ||
 !selectedTitle ||
 !selectedTitle
 .toLowerCase()
 .startsWith(
 'file:'
 )
 ) {
 return {
 success: false,
 reason:
 'invalid-image'
 };
 }

 const identity =
 await resolveArtistArtworkIdentity(
 artistInput
 );

 if (!identity) {
 return {
 success: false,
 reason:
 'artist-not-found'
 };
 }

 const candidatesResult =
 await findArtistArtworkCandidates(
 artistInput
 );

 const candidate =
 candidatesResult
 ?.candidates
 ?.find(
 item =>
 normalizeFileTitle(
 item?.fileTitle
 ) ===
 normalizeFileTitle(
 selectedTitle
 )
 );

 if (!candidate) {
 return {
 success: false,
 reason:
 'image-not-associated'
 };
 }

 const commonsImage =
 await resolveCommonsImage(
 candidate.fileTitle
 );

 if (
 !commonsImage?.imageUrl
 ) {
 return {
 success: false,
 reason:
 'image-not-found'
 };
 }

 const downloaded =
 await downloadImage(
 commonsImage.imageUrl
 );

 if (!downloaded) {
 return {
 success: false,
 reason:
 'download-failed'
 };
 }

 const saved =
 artistArtworkStorage
 .saveArtworkBuffer(
 downloaded.buffer,
 downloaded.contentType
 );

 if (!saved) {
 return {
 success: false,
 reason:
 'unsupported-image'
 };
 }

 const artwork =
 artistArtworkStorage
 .setArtwork(
 artistKey,
 {
 filePath:
 saved.filePath,
 thumbnailPath:
 saved.thumbnailPath ||
 null,
 hash:
 saved.hash,
 extension:
 saved.extension,
 artistName:
 identity.artistName,
 musicBrainz: {
 artistId:
 identity.musicBrainzArtist.id,
 name:
 identity.musicBrainzArtist.name,
 sortName:
 identity.musicBrainzArtist.sortName,
 disambiguation:
 identity.musicBrainzArtist
 .disambiguation,
 type:
 identity.musicBrainzArtist.type,
 country:
 identity.musicBrainzArtist.country
 },
 wikidata: {
 entityId:
 identity.wikidataEntity.id,
 resolution:
 identity.wikidataEntity.resolution,
 url:
 `https://www.wikidata.org/wiki/${identity.wikidataEntity.id}`,
 metadata:
 identity.entityMetadata
 },
 commons:
 commonsImage.metadata
 }
 );

 if (!artwork) {
 return {
 success: false,
 reason:
 'save-failed'
 };
 }

 debugEngine.addLog(
 'ARTIST_ARTWORK',
 'success',
 `Выбрано artist artwork "${candidate.fileTitle}" для "${identity.artistName}".`
 );

 return {
 success: true,
 artwork
 };
}

async function findAndSaveArtistArtwork(
 artistInput
) {
 const candidates =
 await findArtistArtworkCandidates(
 artistInput
 );

 const primary =
 candidates?.candidates
 ?.find(
 candidate =>
 candidate.isPrimary
 ) ||
 candidates?.candidates?.[0];

 if (!primary) {
 return {
 success: false,
 reason:
 candidates?.reason ||
 'image-not-found'
 };
 }

 return saveSelectedArtistArtwork(
 artistInput,
 primary.fileTitle
 );
}

function removeArtistArtwork(
 artistKey
) {
 return artistArtworkStorage
 .removeArtwork(
 artistKey
 );
}

module.exports = {
 findAndSaveArtistArtwork,
 findArtistArtworkCandidates,
 fetchArtistArtworkPreview,
 saveSelectedArtistArtwork,
 getArtistArtwork:
 artistArtworkStorage.getArtwork,
 getAllArtistArtwork:
 artistArtworkStorage.getAllArtwork,
 removeArtistArtwork
};