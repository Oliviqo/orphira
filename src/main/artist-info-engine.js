const {
 net
} = require('electron');
const cheerio =
 require('cheerio');
const {
 getUserAgent
} = require('./app-identity');
const artistInfoStorage =
 require('./artist-info-storage');

const CACHE_TTL_MS =
 24 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS =
 15000;
const ARTIST_INFO_SCHEMA_VERSION =
 4;

const cache =
 new Map();

const lastRequestAt = {
 musicbrainz: 0,
 wikidata: 0,
 wikipedia: 0
};

const intervals = {
 musicbrainz: 1100,
 wikidata: 180,
 wikipedia: 120
};

function sleep(
 milliseconds
) {
 return new Promise(
 resolve =>
 setTimeout(
 resolve,
 milliseconds
 )
 );
}

function normalizeText(
 value
) {
 return String(
 value || ''
 )
 .normalize('NFKC')
 .replace(/\s+/g, ' ')
 .trim()
 .toLowerCase();
}

function normalizeDisplayText(
 value
) {
 return String(
 value || ''
 )
 .normalize('NFKC')
 .replace(/\u00a0/g, ' ')
 .replace(/[ \t]+/g, ' ')
 .replace(/\s*\n\s*/g, ' ')
 .replace(/\s+/g, ' ')
 .trim();
}

function normalizeLanguage(
 value
) {
 const language =
 String(
 value || 'en'
 )
 .trim()
 .toLowerCase()
 .split('-')[0];

 return /^[a-z]{2,3}$/.test(
 language
 )
 ? language
 : 'en';
}

async function waitForProvider(
 provider
) {
 const interval =
 intervals[provider] ||
 120;

 const elapsed =
 Date.now() -
 (
 lastRequestAt[
 provider
 ] || 0
 );

 if (
 elapsed < interval
 ) {
 await sleep(
 interval - elapsed
 );
 }

 lastRequestAt[
 provider
 ] =
 Date.now();
}

async function fetchJson(
 url,
 provider
) {
 await waitForProvider(
 provider
 );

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
 headers: {
 'User-Agent':
 getUserAgent(),
 Accept:
 'application/json'
 },
 signal:
 controller.signal,
 redirect:
 'follow'
 }
 );

 if (!response.ok) {
 return null;
 }

 return await response.json();
 } catch (error) {
 return null;
 } finally {
 clearTimeout(
 timer
 );
 }
}

function calculateMusicBrainzScore(
 candidate,
 expectedName
) {
 const expected =
 normalizeText(
 expectedName
 );

 const candidateName =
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
 candidateName === expected ||
 sortName === expected
 ) {
 identityScore = 1000;
 } else if (
 aliases.some(
 alias =>
 normalizeText(
 alias?.name
 ) === expected
 )
 ) {
 identityScore = 900;
 } else if (
 candidateName &&
 expected &&
 (
 candidateName.includes(
 expected
 ) ||
 expected.includes(
 candidateName
 )
 )
 ) {
 identityScore = 300;
 }

 return (
 identityScore +
 (
 Number(
 candidate?.score
 ) || 0
 )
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

 const query =
 `artist:"${cleanName.replace(/["\\]/g, ' ')}"`;

 const url =
 `https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(query)}&fmt=json&limit=10`;

 const data =
 await fetchJson(
 url,
 'musicbrainz'
 );

 const artists =
 Array.isArray(
 data?.artists
 )
 ? data.artists
 : [];

 let best = null;
 let bestScore = -1;

 artists.forEach(
 candidate => {
 const score =
 calculateMusicBrainzScore(
 candidate,
 cleanName
 );

 if (
 score > bestScore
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
 best.name ||
 cleanName,
 type:
 best.type ||
 null,
 country:
 best.country ||
 null,
 begin:
 best['life-span']
 ?.begin ||
 null,
 end:
 best['life-span']
 ?.end ||
 null,
 ended:
 best['life-span']
 ?.ended === true
 };
}

async function resolveWikidataId(
 musicBrainzId
) {
 if (!musicBrainzId) {
 return null;
 }

 const sparql =
 `SELECT ?item WHERE { ?item wdt:P434 "${musicBrainzId}". } LIMIT 1`;

 const url =
 `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparql)}&format=json`;

 const data =
 await fetchJson(
 url,
 'wikidata'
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

function isMusicalDescription(
 value
) {
 const description =
 normalizeText(
 value
 );

 if (!description) {
 return false;
 }

 const signals = [
 'singer',
 'musician',
 'rapper',
 'songwriter',
 'composer',
 'record producer',
 'musical group',
 'rock band',
 'music band',
 'band',
 'vocalist',
 'disc jockey',
 'dj',
 'певец',
 'певица',
 'музыкант',
 'рэпер',
 'рэп-исполнитель',
 'автор песен',
 'композитор',
 'музыкальная группа',
 'рок-группа',
 'исполнительница',
 'исполнитель'
 ];

 return signals.some(
 signal =>
 description.includes(
 signal
 )
 );
}

async function searchWikidataArtist(
 artistName,
 language
) {
 const cleanName =
 String(
 artistName || ''
 )
 .trim();

 if (!cleanName) {
 return null;
 }

 const languages =
 Array.from(
 new Set([
 language,
 'en'
 ])
 );

 const candidates =
 new Map();

 for (
 const searchLanguage
 of languages
 ) {
 const params =
 new URLSearchParams({
 action:
 'wbsearchentities',
 search:
 cleanName,
 language:
 searchLanguage,
 uselang:
 searchLanguage,
 type:
 'item',
 limit:
 '10',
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
 'wikidata'
 );

 const results =
 Array.isArray(
 data?.search
 )
 ? data.search
 : [];

 results.forEach(
 candidate => {
 if (
 candidate?.id &&
 !candidates.has(
 candidate.id
 )
 ) {
 candidates.set(
 candidate.id,
 candidate
 );
 }
 }
 );
 }

 const expected =
 normalizeText(
 cleanName
 );

 let best = null;
 let bestScore = -1;

 for (
 const candidate
 of candidates.values()
 ) {
 const label =
 normalizeText(
 candidate?.label
 );

 const aliases =
 Array.isArray(
 candidate?.aliases
 )
 ? candidate.aliases
 .map(
 alias =>
 normalizeText(
 alias
 )
 )
 : [];

 let score = 0;

 if (
 label === expected
 ) {
 score += 1000;
 } else if (
 aliases.includes(
 expected
 )
 ) {
 score += 900;
 } else if (
 label &&
 (
 label.includes(
 expected
 ) ||
 expected.includes(
 label
 )
 )
 ) {
 score += 250;
 }

 if (
 isMusicalDescription(
 candidate?.description
 )
 ) {
 score += 250;
 }

 if (
 score > bestScore
 ) {
 best =
 candidate;
 bestScore =
 score;
 }
 }

 if (
 !best?.id ||
 bestScore < 900
 ) {
 return null;
 }

 return best.id;
}

async function fetchWikidataEntity(
 wikidataId,
 language
) {
 if (!wikidataId) {
 return null;
 }

 const languages =
 Array.from(
 new Set([
 language,
 'en'
 ])
 )
 .join('|');

 const params =
 new URLSearchParams({
 action:
 'wbgetentities',
 ids:
 wikidataId,
 props:
 'labels|descriptions|sitelinks|claims',
 languages,
 sitefilter:
 `${language}wiki|enwiki`,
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
 'wikidata'
 );

 return (
 data?.entities?.[
 wikidataId
 ] ||
 null
 );
}

function getClaimEntityIds(
 entity,
 property
) {
 const claims =
 entity?.claims?.[
 property
 ];

 if (
 !Array.isArray(
 claims
 )
 ) {
 return [];
 }

 return claims
 .map(
 claim =>
 claim?.mainsnak
 ?.datavalue
 ?.value
 ?.id
 )
 .filter(Boolean);
}

async function fetchEntityLabels(
 entityIds,
 language
) {
 const ids =
 Array.from(
 new Set(
 entityIds.filter(Boolean)
 )
 );

 if (
 ids.length === 0
 ) {
 return {};
 }

 const params =
 new URLSearchParams({
 action:
 'wbgetentities',
 ids:
 ids.join('|'),
 props:
 'labels',
 languages:
 `${language}|en`,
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
 'wikidata'
 );

 const entities =
 data?.entities || {};

 const result = {};

 ids.forEach(
 id => {
 const entity =
 entities[id];

 result[id] =
 entity?.labels?.[
 language
 ]?.value ||
 entity?.labels?.en
 ?.value ||
 null;
 }
 );

 return result;
}

function normalizeWikipediaUrl(
 href,
 language
) {
 const raw =
 String(
 href || ''
 )
 .trim();

 if (
 !raw ||
 raw.startsWith('#') ||
 raw.startsWith('javascript:')
 ) {
 return null;
 }

 try {
 let url = null;

 if (
 raw.startsWith('//')
 ) {
 url =
 new URL(
 `https:${raw}`
 );
 } else if (
 raw.startsWith('/')
 ) {
 url =
 new URL(
 raw,
 `https://${language}.wikipedia.org`
 );
 } else if (
 /^https?:\/\//i.test(
 raw
 )
 ) {
 url =
 new URL(
 raw
 );
 } else {
 return null;
 }

 if (
 url.protocol !== 'https:' &&
 url.protocol !== 'http:'
 ) {
 return null;
 }

 return url.toString();
 } catch (error) {
 return null;
 }
}

function removeWikipediaNoise(
 $,
 root
) {
 root.find(
 [
 'script',
 'style',
 'noscript',
 'figure',
 '.mw-editsection',
 '.mw-ref',
 '.reference',
 '.references',
 '.reflist',
 '.mw-references-wrap',
 '.navbox',
 '.vertical-navbox',
 '.sidebar',
 '.metadata',
 '.ambox',
 '.tmbox',
 '.ombox',
 '.cmbox',
 '.fmbox',
 '.imbox',
 '.hatnote',
 '.shortdescription',
 '.authority-control',
 '.mw-empty-elt',
 '.noprint',
 '.nomobile',
 '.portal',
 '.sistersitebox'
 ].join(',')
 )
 .remove();

 root.find('sup')
 .each(
 (
 index,
 element
 ) => {
 const node =
 $(element);

 if (
 node.find(
 'a[href*="#cite_note"]'
 ).length >
 0 ||
 node.attr('typeof') ===
 'mw:Extension/ref'
 ) {
 node.remove();
 }
 }
 );

 return root;
}

function extractLinks(
 $,
 node,
 language
) {
 const links = [];
 const seen =
 new Set();

 node.find('a[href]')
 .addBack('a[href]')
 .each(
 (
 index,
 element
 ) => {
 const anchor =
 $(element);

 const text =
 normalizeDisplayText(
 anchor.text()
 );

 const url =
 normalizeWikipediaUrl(
 anchor.attr('href'),
 language
 );

 if (
 !text ||
 !url
 ) {
 return;
 }

 const key =
 `${text}|||${url}`;

 if (
 seen.has(
 key
 )
 ) {
 return;
 }

 seen.add(
 key
 );

 links.push({
 text,
 url
 });
 }
 );

 return links;
}

function createRichText(
 $,
 node,
 language
) {
 const text =
 normalizeDisplayText(
 node.text()
 );

 if (!text) {
 return null;
 }

 return {
 text,
 links:
 extractLinks(
 $,
 node,
 language
 )
 };
}

function getDirectElements(
 $,
 root,
 selector
) {
 const result = [];

 root.children()
 .each(
 (
 index,
 element
 ) => {
 const node =
 $(element);

 if (
 node.is(
 selector
 )
 ) {
 result.push(
 node
 );
 }
 }
 );

 return result;
}

function parseTable(
 $,
 table,
 language
) {
 const caption =
 table.children('caption')
 .first();

 const rows = [];
 const grid = [];
 let maximumColumns = 0;

 const rowElements =
 table.find('tr')
 .toArray();

 rowElements.forEach(
 (
 rowElement,
 rowIndex
 ) => {
 if (!grid[rowIndex]) {
 grid[rowIndex] = [];
 }

 let columnIndex = 0;

 const cellElements =
 $(rowElement)
 .children('th, td')
 .toArray();

 cellElements.forEach(
 cellElement => {
 while (
 grid[rowIndex][columnIndex]
 ) {
 columnIndex++;
 }

 const cell =
 $(cellElement);

 const richText =
 createRichText(
 $,
 cell,
 language
 );

 const rowspan =
 Math.max(
 1,
 parseInt(
 cell.attr('rowspan') ||
 '1',
 10
 ) || 1
 );

 const colspan =
 Math.max(
 1,
 parseInt(
 cell.attr('colspan') ||
 '1',
 10
 ) || 1
 );

 const cellData = {
 text:
 richText?.text ||
 '',
 links:
 richText?.links ||
 [],
 header:
 cell.is('th'),
 rowspan,
 colspan
 };

 for (
 let rowOffset = 0;
 rowOffset < rowspan;
 rowOffset++
 ) {
 const targetRow =
 rowIndex +
 rowOffset;

 if (!grid[targetRow]) {
 grid[targetRow] = [];
 }

 for (
 let columnOffset = 0;
 columnOffset < colspan;
 columnOffset++
 ) {
 const targetColumn =
 columnIndex +
 columnOffset;

 grid[targetRow][
 targetColumn
 ] = {
 ...cellData,
 origin:
 rowOffset === 0 &&
 columnOffset === 0
 };
 }
 }

 columnIndex +=
 colspan;
 }
 );

 maximumColumns =
 Math.max(
 maximumColumns,
 grid[rowIndex].length
 );
 }
 );

 grid.forEach(
 row => {
 const normalizedRow = [];

 for (
 let index = 0;
 index <
 maximumColumns;
 index++
 ) {
 const cell =
 row[index] ||
 {
 text: '',
 links: [],
 header: false,
 rowspan: 1,
 colspan: 1,
 origin: false
 };

 normalizedRow.push({
 text:
 cell.text,
 links:
 cell.links,
 header:
 Boolean(cell.header)
 });
 }

 rows.push(
 normalizedRow
 );
 }
 );

 if (
 rows.length === 0 ||
 maximumColumns === 0
 ) {
 return null;
 }

 return {
 caption:
 normalizeDisplayText(
 caption.text()
 ) || null,
 columns:
 maximumColumns,
 rows
 };
}

function parseList(
 $,
 list,
 language
) {
 const items = [];

 list.children('li')
 .each(
 (
 index,
 element
 ) => {
 const item =
 $(element)
 .clone();

 item.children(
 'ul, ol'
 )
 .remove();

 const richText =
 createRichText(
 $,
 item,
 language
 );

 if (
 richText?.text
 ) {
 items.push(
 richText
 );
 }
 }
 );

 if (
 items.length === 0
 ) {
 return null;
 }

 return {
 type:
 list.is('ol')
 ? 'ordered-list'
 : 'list',
 items
 };
}

function parseContentNodes(
 $,
 elements,
 language
) {
 const blocks = [];

 elements.forEach(
 node => {
 if (
 node.is(
 'p'
 )
 ) {
 const richText =
 createRichText(
 $,
 node,
 language
 );

 if (
 richText?.text &&
 richText.text.length >= 12
 ) {
 blocks.push({
 type:
 'paragraph',
 ...richText
 });
 }

 return;
 }

 if (
 node.is(
 'ul, ol'
 )
 ) {
 const list =
 parseList(
 $,
 node,
 language
 );

 if (list) {
 blocks.push(
 list
 );
 }

 return;
 }

 if (
 node.is(
 'table'
 )
 ) {
 const table =
 parseTable(
 $,
 node,
 language
 );

 if (table) {
 blocks.push({
 type:
 'table',
 ...table
 });
 }

 return;
 }

 if (
 node.is(
 'h3, h4'
 )
 ) {
 const title =
 normalizeDisplayText(
 node.text()
 );

 if (title) {
 blocks.push({
 type:
 'subheading',
 title
 });
 }
 }
 }
 );

 return blocks;
}

function collectArticleTopLevelNodes(
 $,
 root
) {
 const nodes = [];

 root.children()
 .each(
 (
 index,
 element
 ) => {
 const node =
 $(element);

 if (
 node.is(
 'p, ul, ol, table, h2, h3, h4'
 )
 ) {
 nodes.push(
 node
 );
 return;
 }

 if (
 node.is(
 '.mw-heading'
 )
 ) {
 const heading =
 node.find(
 'h2, h3, h4'
 )
 .first();

 if (
 heading.length >
 0
 ) {
 nodes.push(
 heading
 );
 }

 return;
 }

 if (
 node.is(
 'div, section'
 )
 ) {
 node.children(
 'p, ul, ol, table, h2, h3, h4, .mw-heading'
 )
 .each(
 (
 childIndex,
 childElement
 ) => {
 const child =
 $(childElement);

 if (
 child.is(
 '.mw-heading'
 )
 ) {
 const heading =
 child.find(
 'h2, h3, h4'
 )
 .first();

 if (
 heading.length >
 0
 ) {
 nodes.push(
 heading
 );
 }
 } else {
 nodes.push(
 child
 );
 }
 }
 );
 }
 }
 );

 return nodes;
}

function buildWikipediaArticle(
 html,
 language
) {
 const $ =
 cheerio.load(
 html
 );

 const root =
 $('.mw-parser-output')
 .first();

 if (
 root.length === 0
 ) {
 return {
 lead: [],
 sections: []
 };
 }

 removeWikipediaNoise(
 $,
 root
 );

 const nodes =
 collectArticleTopLevelNodes(
 $,
 root
 );

 const leadBlocks = [];
 const sections = [];
 let currentSection =
 null;

 nodes.forEach(
 node => {
 if (
 node.is('h2')
 ) {
 const title =
 normalizeDisplayText(
 node.text()
 );

 if (!title) {
 return;
 }

 const normalizedTitle =
 normalizeText(
 title
 );

 const ignored =
 new Set([
 'references',
 'notes',
 'notes and references',
 'footnotes',
 'sources',
 'external links',
 'further reading',
 'bibliography',
 'see also',
 'примечания',
 'ссылки',
 'внешние ссылки',
 'источники',
 'литература',
 'см. также',
 'см также'
 ]);

 if (
 ignored.has(
 normalizedTitle
 )
 ) {
 currentSection = null;
 return;
 }

 currentSection = {
 title,
 blocks: []
 };

 sections.push(
 currentSection
 );

 return;
 }

 const blocks =
 parseContentNodes(
 $,
 [node],
 language
 );

 if (
 blocks.length === 0
 ) {
 return;
 }

 if (
 currentSection
 ) {
 currentSection.blocks.push(
 ...blocks
 );
 } else {
 leadBlocks.push(
 ...blocks
 );
 }
 }
 );

 const lead =
 leadBlocks
 .filter(
 block =>
 block.type ===
 'paragraph'
 )
 .map(
 block => ({
 text:
 block.text,
 links:
 block.links
 })
 );

 return {
 lead,
 sections:
 sections.filter(
 section =>
 section.blocks.length >
 0
 )
 };
}

async function fetchWikipediaParsedPage(
 articleTitle,
 language
) {
 const params =
 new URLSearchParams({
 action:
 'parse',
 page:
 articleTitle,
 prop:
 'text|displaytitle',
 redirects:
 '1',
 format:
 'json',
 origin:
 '*'
 });

 const url =
 `https://${language}.wikipedia.org/w/api.php?${params.toString()}`;

 const data =
 await fetchJson(
 url,
 'wikipedia'
 );

 if (!data?.parse) {
 return null;
 }

 const title =
 String(
 data.parse.title ||
 articleTitle
 ).trim();

 const html =
 String(
 data.parse?.text?.['*'] ||
 ''
 );

 if (!html) {
 return null;
 }

 return {
 title,
 html,
 article:
 buildWikipediaArticle(
 html,
 language
 ),
 url:
 `https://${language}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`
 };
}

function buildBiographyText(
 article
) {
 const paragraphs = [];

 (
 Array.isArray(
 article?.lead
 )
 ? article.lead
 : []
 )
 .forEach(
 item => {
 if (
 item?.text
 ) {
 paragraphs.push(
 item.text
 );
 }
 }
 );

 (
 Array.isArray(
 article?.sections
 )
 ? article.sections
 : []
 )
 .forEach(
 section => {
 (
 Array.isArray(
 section?.blocks
 )
 ? section.blocks
 : []
 )
 .forEach(
 block => {
 if (
 block?.type ===
 'paragraph' &&
 block.text
 ) {
 paragraphs.push(
 block.text
 );
 }
 }
 );
 }
 );

 return paragraphs
 .join(
 '\n\n'
 )
 .trim();
}

async function resolveWikipedia(
 entity,
 requestedLanguage
) {
 const candidates = [];

 const requestedTitle =
 entity?.sitelinks?.[
 `${requestedLanguage}wiki`
 ]?.title;

 if (requestedTitle) {
 candidates.push({
 title:
 requestedTitle,
 language:
 requestedLanguage,
 fallback:
 false
 });
 }

 if (
 requestedLanguage !== 'en'
 ) {
 const englishTitle =
 entity?.sitelinks
 ?.enwiki?.title;

 if (englishTitle) {
 candidates.push({
 title:
 englishTitle,
 language:
 'en',
 fallback:
 true
 });
 }
 }

 for (
 const candidate
 of candidates
 ) {
 const page =
 await fetchWikipediaParsedPage(
 candidate.title,
 candidate.language
 );

 if (!page) {
 continue;
 }

 const biography =
 buildBiographyText(
 page.article
 );

 if (
 !biography &&
 page.article.sections.length ===
 0
 ) {
 continue;
 }

 return {
 ...page,
 biography,
 language:
 candidate.language,
 fallback:
 candidate.fallback
 };
 }

 return null;
}

function createTeaser(
 article,
 biography
) {
 const firstLead =
 Array.isArray(
 article?.lead
 ) &&
 article.lead[0]?.text
 ? article.lead[0].text
 : biography;

 const text =
 normalizeDisplayText(
 firstLead
 );

 if (
 text.length <= 170
 ) {
 return text;
 }

 const candidate =
 text.slice(
 0,
 170
 );

 const sentenceEnd =
 Math.max(
 candidate.lastIndexOf('.'),
 candidate.lastIndexOf('!'),
 candidate.lastIndexOf('?')
 );

 if (
 sentenceEnd >= 95
 ) {
 return candidate
 .slice(
 0,
 sentenceEnd + 1
 )
 .trim();
 }

 const lastSpace =
 candidate.lastIndexOf(' ');

 return `${candidate.slice(
 0,
 lastSpace > 110
 ? lastSpace
 : 165
 ).trim()}…`;
}

async function resolveArtistEntity(
 artistName,
 language
) {
 const musicBrainz =
 await resolveMusicBrainzArtist(
 artistName
 );

 let wikidataId =
 musicBrainz?.id
 ? await resolveWikidataId(
 musicBrainz.id
 )
 : null;

 if (!wikidataId) {
 wikidataId =
 await searchWikidataArtist(
 artistName,
 language
 );
 }

 if (!wikidataId) {
 return {
 musicBrainz,
 wikidataId: null,
 entity: null,
 wikipedia: null
 };
 }

 let entity =
 await fetchWikidataEntity(
 wikidataId,
 language
 );

 let wikipedia =
 entity
 ? await resolveWikipedia(
 entity,
 language
 )
 : null;

 if (!wikipedia) {
 const fallbackId =
 await searchWikidataArtist(
 artistName,
 language
 );

 if (
 fallbackId &&
 fallbackId !== wikidataId
 ) {
 const fallbackEntity =
 await fetchWikidataEntity(
 fallbackId,
 language
 );

 const fallbackWikipedia =
 fallbackEntity
 ? await resolveWikipedia(
 fallbackEntity,
 language
 )
 : null;

 if (fallbackWikipedia) {
 wikidataId =
 fallbackId;
 entity =
 fallbackEntity;
 wikipedia =
 fallbackWikipedia;
 }
 }
 }

 return {
 musicBrainz,
 wikidataId,
 entity,
 wikipedia
 };
}

async function getArtistInfo(
 artistInput,
 requestedLanguage = 'en'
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

 const language =
 normalizeLanguage(
 requestedLanguage
 );

 if (
 !artistName ||
 !artistKey
 ) {
 return {
 success: false,
 reason:
 'invalid-artist'
 };
 }

 const cacheKey =
 `${normalizeText(artistKey)}:${language}`;

 const persistent =
 artistInfoStorage.get(
 artistKey,
 language
 );

 if (
 persistent?.success &&
 persistent.schemaVersion ===
 ARTIST_INFO_SCHEMA_VERSION &&
 persistent.article
 ) {
 cache.set(
 cacheKey,
 {
 savedAt:
 Date.now(),
 value:
 persistent
 }
 );

 return persistent;
 }

 const cached =
 cache.get(
 cacheKey
 );

 if (
 cached &&
 Date.now() -
 cached.savedAt <
 CACHE_TTL_MS
 ) {
 return cached.value;
 }

 const resolved =
 await resolveArtistEntity(
 artistName,
 language
 );

 if (!resolved.wikidataId) {
 return {
 success: false,
 reason:
 resolved.musicBrainz
 ? 'wikidata-not-found'
 : 'artist-not-found'
 };
 }

 if (!resolved.entity) {
 return {
 success: false,
 reason:
 'wikidata-not-found'
 };
 }

 if (!resolved.wikipedia) {
 return {
 success: false,
 reason:
 'biography-not-found'
 };
 }

 const entity =
 resolved.entity;

 const occupationIds =
 getClaimEntityIds(
 entity,
 'P106'
 );

 const genreIds =
 getClaimEntityIds(
 entity,
 'P136'
 );

 const countryIds =
 getClaimEntityIds(
 entity,
 'P27'
 );

 const originIds =
 getClaimEntityIds(
 entity,
 'P495'
 );

 const labels =
 await fetchEntityLabels(
 [
 ...occupationIds,
 ...genreIds,
 ...countryIds,
 ...originIds
 ],
 language
 );

 const mapLabels =
 ids =>
 ids
 .map(
 id =>
 labels[id]
 )
 .filter(Boolean);

 const musicBrainz =
 resolved.musicBrainz;

 const wikipedia =
 resolved.wikipedia;

 const facts = {
 type:
 musicBrainz?.type ||
 null,
 country:
 musicBrainz?.country ||
 null,
 begin:
 musicBrainz?.begin ||
 null,
 end:
 musicBrainz?.end ||
 null,
 ended:
 musicBrainz?.ended ===
 true,
 occupations:
 mapLabels(
 occupationIds
 ).slice(
 0,
 3
 ),
 genres:
 mapLabels(
 genreIds
 ).slice(
 0,
 4
 ),
 countries:
 mapLabels(
 countryIds
 ).slice(
 0,
 2
 ),
 origins:
 mapLabels(
 originIds
 ).slice(
 0,
 2
 )
 };

 const value = {
 schemaVersion:
 ARTIST_INFO_SCHEMA_VERSION,
 success: true,
 artistId:
 artistKey,
 artistName:
 musicBrainz?.name ||
 artistName,
 musicBrainzId:
 musicBrainz?.id ||
 null,
 wikidataId:
 resolved.wikidataId,
 language:
 wikipedia.language,
 requestedLanguage:
 language,
 languageFallback:
 wikipedia.fallback,
 teaser:
 createTeaser(
 wikipedia.article,
 wikipedia.biography
 ),
 biography:
 wikipedia.biography,
 article:
 wikipedia.article,
 facts,
 source: {
 provider:
 'Wikipedia',
 title:
 wikipedia.title,
 url:
 wikipedia.url,
 license:
 'CC BY-SA',
 licenseUrl:
 'https://creativecommons.org/licenses/by-sa/4.0/'
 }
 };

 cache.set(
 cacheKey,
 {
 savedAt:
 Date.now(),
 value
 }
 );

 artistInfoStorage.set(
 artistKey,
 language,
 value
 );

 return value;
}

module.exports = {
 getArtistInfo
};