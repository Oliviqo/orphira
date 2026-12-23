/**
 * ORPHIRA - LIBRARY LIST VIEW
 * Табличное представление Albums / Artists / Folders.
 * Grid остаётся в LibraryViewsManager, а этот модуль изолирует List View.
 */
class LibraryListViewManager {
 constructor() {
 this.currentContainer = null;
 }

 render(view, container, library) {
 if (!container) return;

 this.currentContainer = container;
 container.innerHTML = '';
 container.classList.add('library-list-mode');

 const safeLibrary =
 Array.isArray(library)
 ? library
 : [];

 if (view === 'albums') {
 this._renderAlbums(
 container,
 safeLibrary
 );
 return;
 }

 if (view === 'artists') {
 this._renderArtists(
 container,
 safeLibrary
 );
 return;
 }

 if (view === 'folders') {
 this._renderFolders(
 container,
 safeLibrary
 );
 }
 }

 _getSourceList(library) {
 const source =
 Array.isArray(window.state?.currentList)
 ? window.state.currentList
 : library;

 const uniqueTracks =
 new Map();

 source.forEach(track => {
 if (
 !track ||
 track.isSectionHeader ||
 !track.id
 ) {
 return;
 }

 if (!uniqueTracks.has(track.id)) {
 uniqueTracks.set(
 track.id,
 track
 );
 }
 });

 return Array.from(
 uniqueTracks.values()
 );
 }

 _getSearchData() {
 const query =
 window.Search?.inputEl?.value
 ?.trim()
 ?.toLowerCase() ||
 '';

 const converted =
 query &&
 window.convertKeyboardLayout
 ? window
 .convertKeyboardLayout(query)
 .toLowerCase()
 : '';

 return {
 query,
 converted,
 isSearching:
 query.length > 0
 };
 }

 _compareValues(
 valueA,
 valueB,
 order = 'asc'
 ) {
 let a =
 valueA === null ||
 valueA === undefined
 ? ''
 : valueA;

 let b =
 valueB === null ||
 valueB === undefined
 ? ''
 : valueB;

 if (typeof a === 'string') {
 a = a.toLowerCase();
 }

 if (typeof b === 'string') {
 b = b.toLowerCase();
 }

 if (a < b) {
 return order === 'asc'
 ? -1
 : 1;
 }

 if (a > b) {
 return order === 'asc'
 ? 1
 : -1;
 }

 return 0;
 }

 _getMaximumTrackScore(tracks) {
 if (!Array.isArray(tracks)) {
 return 0;
 }

 let result = 0;

 tracks.forEach(track => {
 const score =
 Number(track?._score) || 0;

 if (score > result) {
 result = score;
 }
 });

 return result;
 }

 _getEntitySearchScore(
 text,
 tracks,
 query,
 converted
 ) {
 const normalizedText =
 String(text || '')
 .toLowerCase();

 let bonus = 0;

 if (
 query &&
 normalizedText === query
 ) {
 bonus = 3000;
 } else if (
 query &&
 normalizedText.startsWith(query)
 ) {
 bonus = 2000;
 } else if (
 query &&
 normalizedText.includes(query)
 ) {
 bonus = 1000;
 } else if (
 converted &&
 normalizedText.includes(converted)
 ) {
 bonus = 800;
 }

 return (
 bonus +
 this._getMaximumTrackScore(
 tracks
 )
 );
 }

  _createListStructure(
 container,
 header
 ) {
 const shell =
 document.createElement('div');

 shell.className =
 'library-list-shell';

 const body =
 document.createElement('div');

 body.className =
 'library-list-body';

 shell.appendChild(
 header
 );

 shell.appendChild(
 body
 );

 container.appendChild(
 shell
 );

 return body;
 }

 _createHeader(
 className,
 columns,
 view
 ) {
 const header =
 document.createElement('div');

 header.className =
 `tracklist-header library-list-header ${className}`;

 columns.forEach(column => {
 const cell =
 document.createElement('div');

 if (column.className) {
 cell.className =
 column.className;
 }
 if (column.gridColumn) {
 cell.style.gridColumn =
 column.gridColumn;
 }
 if (column.i18n) {
 cell.setAttribute(
 'data-i18n',
 column.i18n
 );
 }

 cell.textContent =
 column.text || '';

 if (
 column.sortField &&
 window.LibraryViews
 ?.sortConfig?.[view]
 ) {
 cell.classList.add(
 'sortable'
 );

 cell.dataset.sort =
 column.sortField;

 cell.addEventListener(
 'click',
 () => {
 const config =
 window.LibraryViews
 .sortConfig[view];

 if (
 config.field ===
 column.sortField
 ) {
 config.order =
 config.order === 'asc'
 ? 'desc'
 : 'asc';
 } else {
 config.field =
 column.sortField;
 config.order =
 'asc';
 }

 window.LibraryViews
 .renderGrid(
 view
 );

 window.LibraryViews
 .updateHeaderInfo(
 this._getEntityCount(
 view
 )
 );
 }
 );
 }

 header.appendChild(
 cell
 );
 });

 return header;
 }

 _getEntityCount(view) {
 const source =
 this._getSourceList(
 window.state?.library || []
 );

 if (
 view === 'albums' &&
 window.AlbumIdentity
 ) {
 return window.AlbumIdentity
 .buildReleases(
 source
 ).length;
 }

 if (
 view === 'artists' &&
 window.ArtistIdentity
 ) {
 return window.ArtistIdentity
 .getEntities(
 source
 ).length;
 }

 if (view === 'folders') {
 return this._buildFolders(
 window.state?.library || []
 ).length;
 }

 return 0;
 }

 _getArtistReleaseYears(
 artist
 ) {
 const years =
 Array.isArray(
 artist?.albums
 )
 ? artist.albums
 .map(album =>
 Number(album?.year)
 )
 .filter(year =>
 Number.isFinite(year) &&
 year >= 1000 &&
 year <= 9999
 )
 .map(year =>
 Math.floor(year)
 )
 : [];

 if (years.length === 0) {
 return '—';
 }

 const uniqueYears =
 [...new Set(years)]
 .sort(
 (a, b) =>
 a - b
 );

 if (
 uniqueYears.length === 1
 ) {
 return String(
 uniqueYears[0]
 );
 }

 return `${
 uniqueYears[0]
 }–${
 uniqueYears[
 uniqueYears.length - 1
 ]
 }`;
 }

 _createCover(
 coverPath,
 type,
 fallbackPath
 ) {
 const cover =
 document.createElement('div');

 cover.className =
 `library-list-cover library-list-cover-${type}`;

 if (coverPath) {
 cover.style.backgroundImage =
 `url("media://${encodeURIComponent(coverPath)}")`;
 } else {
 cover.innerHTML = `
 <svg viewBox="0 0 24 24" aria-hidden="true">
 <path d="${fallbackPath}"></path>
 </svg>
 `;
 }

 return cover;
 }

 _createPlayButton(
 tooltipKey
 ) {
 const button =
 document.createElement('button');
 button.className =
 'library-list-play-btn';
 button.setAttribute(
 'data-i18n-tooltip',
 tooltipKey
 );
 button.innerHTML = `
 <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
 <path d="M9.15 6.15C8.55 5.76 7.75 6.19 7.75 6.9v10.2c0 .71.8 1.14 1.4.75l8.05-5.1a.89.89 0 0 0 0-1.5l-8.05-5.1z"></path>
 </svg>
 `;
 return button;
 }

 _createMainIdentityCell(
 cover,
 title,
 subtitle = ''
 ) {
 const identity =
 document.createElement('div');

 identity.className =
 'library-list-identity';

 const text =
 document.createElement('div');

 text.className =
 'library-list-identity-text';

 const titleElement =
 document.createElement('div');

 titleElement.className =
 'library-list-primary';

 titleElement.textContent =
 title || '';

 text.appendChild(
 titleElement
 );

 if (subtitle) {
 const subtitleElement =
 document.createElement('div');

 subtitleElement.className =
 'library-list-secondary library-list-mobile-secondary';

 subtitleElement.textContent =
 subtitle;

 text.appendChild(
 subtitleElement
 );
 }

 identity.appendChild(
 cover
 );
 identity.appendChild(
 text
 );

 return identity;
 }

 _getAlbumPlaybackList(album) {
 if (
 !Array.isArray(album?.tracks)
 ) {
 return [];
 }

 const tracks =
 [...album.tracks];

 if (!window.AlbumOrder) {
 return tracks;
 }

 const albumOrderContext =
 window.AlbumOrder.createContext(
 tracks
 );

 const getDisplayTitle =
 track => {
 const title =
 String(
 track?.title || ''
 ).trim();

 if (
 title &&
 title.toLowerCase() !==
 'unknown track' &&
 title.toLowerCase() !==
 'unknown title'
 ) {
 return title;
 }

 if (!track?.path) {
 return (
 window.i18n?.t(
 'unknown_track'
 ) ||
 'Unknown Track'
 );
 }

 const normalized =
 String(track.path)
 .replace(/\\/g, '/');

 const fileName =
 normalized.substring(
 normalized.lastIndexOf('/') + 1
 );

 return (
 fileName.replace(
 /\.[^.]+$/,
 ''
 ) ||
 window.i18n?.t(
 'unknown_track'
 ) ||
 'Unknown Track'
 );
 };

 const getTrackFilename =
 track => {
 if (!track?.path) {
 return '';
 }

 const normalized =
 String(track.path)
 .replace(/\\/g, '/');

 const fileName =
 normalized.substring(
 normalized.lastIndexOf('/') + 1
 );

 return fileName.replace(
 /\.[^.]+$/,
 ''
 );
 };

 return tracks.sort(
 (a, b) =>
 window.AlbumOrder.compare(
 a,
 b,
 albumOrderContext,
 getDisplayTitle,
 getTrackFilename
 )
 );
 }

 _playAlbum(album) {
 const playbackList =
 this._getAlbumPlaybackList(
 album
 );

 if (
 playbackList.length === 0 ||
 !window.State
 ) {
 return;
 }

 const sourceId =
 `album:${album.id || album.key || album.title || 'list'}`;

 if (window.PlaybackContext) {
 window.PlaybackContext.beginAlbum(
 sourceId
 );
 }

 let startTrack =
 playbackList[0];

 if (
 window.state?.shuffle &&
 playbackList.length > 1
 ) {
 const randomIndex =
 Math.floor(
 Math.random() *
 playbackList.length
 );

 startTrack =
 playbackList[
 randomIndex
 ];
 }

 window.State.playTrack(
 startTrack,
 false,
 sourceId,
 playbackList
 );
 }

 _openAlbum(album) {
 if (window.EntitySurfaceManager) {
 window.EntitySurfaceManager.openAlbum(
 album
 );
 return;
 }

 if (window.AlbumView) {
 window.AlbumView.openAlbum(
 album
 );
 return;
 }

 if (window.LibraryViews) {
 window.LibraryViews.switchView(
 'tracks',
 album.tracks
 );
 }
 }

 _openArtist(artist) {
 if (window.EntitySurfaceManager) {
 window.EntitySurfaceManager.openArtist(
 artist
 );
 return;
 }

 if (
 window.ArtistView &&
 typeof window.ArtistView
 .openArtist === 'function'
 ) {
 window.ArtistView.openArtist(
 artist
 );
 return;
 }

 if (window.LibraryViews) {
 window.LibraryViews.switchView(
 'tracks',
 artist.tracks
 );
 }
 }

 _renderAlbums(
 container,
 library
 ) {
 const listToRender =
 this._getSourceList(
 library
 );

 let albums =
 window.AlbumIdentity
 ? window.AlbumIdentity.buildReleases(
 listToRender
 )
 : [];

 window.LibraryViews
 ?.updateHeaderInfo(
 albums.length
 );

 if (albums.length === 0) {
 this._renderEmpty(
 container,
 'no_albums_found',
 'No albums found'
 );
 return;
 }

 const cfg =
 window.LibraryViews
 ?.sortConfig
 ?.albums || {
 field: 'title',
 order: 'asc'
 };

 const search =
 this._getSearchData();

 if (search.isSearching) {
 albums.forEach(album => {
 album._listRelevance =
 this._getEntitySearchScore(
 album.title,
 album.tracks,
 search.query,
 search.converted
 );
 });

 albums.sort(
 (a, b) =>
 (b._listRelevance || 0) -
 (a._listRelevance || 0)
 );
 } else {
 albums.sort((a, b) => {
 let valueA;
 let valueB;

 if (
 cfg.field ===
 'tracksCount'
 ) {
 valueA =
 a.tracks.length;
 valueB =
 b.tracks.length;
 } else {
 valueA =
 a[cfg.field] ?? '';
 valueB =
 b[cfg.field] ?? '';
 }

 return this._compareValues(
 valueA,
 valueB,
 cfg.order
 );
 });
 }

 const header =
 this._createHeader(
 'library-list-columns-albums',
 [
 {
 i18n: 'col_index',
 text: '#',
 className: 'col-index'
 },
 {
 i18n: 'list_album',
 text: 'Album',
 className: 'col-title',
 sortField: 'title',
 gridColumn: 'span 2'
 },
 {
 i18n: 'col_artist',
 text: 'Artist',
 className: 'col-artist',
 sortField: 'artist'
 },
 {
 i18n: 'list_tracks',
 text: 'Tracks',
 className: 'col-album',
 sortField: 'tracksCount'
 },
 {
 i18n: 'list_year',
 text: 'Year',
 className: 'col-time',
 sortField: 'year'
 }
 ],
 'albums'
 );

 const body =
 this._createListStructure(
 container,
 header
 );

 albums.forEach((album, albumIndex) => {
 const row =
 document.createElement('div');

 row.className =
 'library-list-row library-list-columns-albums';
  row._albumEntity =
 album;

 row.setAttribute(
 'draggable',
 'true'
 );

  const indexCell =
 document.createElement('div');

 indexCell.className =
 'col-index';

 indexCell.textContent =
 String(
 albumIndex + 1
 );

 const coverCell =
 document.createElement('div');

 coverCell.className =
 'library-list-cover-cell';

 const cover =
 this._createCover(
 album.coverPath,
 'album',
 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z'
 );

 const playButton =
 this._createPlayButton(
 'list_play_album'
 );

 cover.appendChild(
 playButton
 );
 coverCell.appendChild(
 cover
 );

 const titleCell =
 document.createElement('div');

 titleCell.className =
 'col-title';

 titleCell.textContent =
 album.title;

 const artistCell =
 document.createElement('div');

 artistCell.className =
 'col-artist';

 artistCell.textContent =
 album.artist ||
 window.i18n?.t(
 'list_unknown_artist'
 ) ||
 'Unknown Artist';

 const tracksCell =
 document.createElement('div');

 tracksCell.className =
 'col-album';

 tracksCell.textContent =
 String(
 album.tracks.length
 );

 const yearCell =
 document.createElement('div');

 yearCell.className =
 'col-time';

 yearCell.textContent =
 album.year
 ? String(album.year)
 : '—';

  row.appendChild(
 indexCell
 );

 row.appendChild(
 coverCell
 );
 row.appendChild(
 titleCell
 );
 row.appendChild(
 artistCell
 );
 row.appendChild(
 tracksCell
 );
 row.appendChild(
 yearCell
 );

 playButton.addEventListener(
 'click',
 e => {
 e.stopPropagation();

 window.AlbumPlaybackState
 ?.handleButton(
 album,
 () => {
 this._playAlbum(
 album
 );
 }
 );
 }
 );

  window.AlbumPlaybackState
 ?.syncEntity(
 row,
 playButton,
 album
 );

 row.addEventListener(
 'click',
 () => {
 this._openAlbum(
 album
 );
 }
 );

        row.addEventListener(
          'contextmenu',
          e => {
            e.preventDefault();
            e.stopPropagation();
            if (
              window.ContextMenu &&
              Array.isArray(album.tracks) &&
              album.tracks.length > 0
            ) {
              window.ContextMenu.showTrackMenu(
                e,
                album.tracks[0],
                album.tracks,
                { type: 'album', album }
              );
            }
          }
        );

 body.appendChild(
 row
 );
 });
 }

 _renderArtists(
 container,
 library
 ) {
 const listToRender =
 this._getSourceList(
 library
 );

 let artists = [];

 if (
 window.ArtistIdentity &&
 typeof window.ArtistIdentity
 .getEntities === 'function'
 ) {
 artists =
 window.ArtistIdentity.getEntities(
 listToRender
 );
 }

 window.LibraryViews
 ?.updateHeaderInfo(
 artists.length
 );

 if (artists.length === 0) {
 this._renderEmpty(
 container,
 'no_artists_found',
 'No artists found'
 );
 return;
 }

 const cfg =
 window.LibraryViews
 ?.sortConfig
 ?.artists || {
 field: 'artist',
 order: 'asc'
 };

 const search =
 this._getSearchData();

 const artistTrackCount =
 artist => {
 return Array.isArray(
 artist?.tracks
 )
 ? artist.tracks.length
 : 0;
 };

 const artistAlbumCount =
 artist => {
 return Array.isArray(
 artist?.albums
 )
 ? artist.albums.length
 : 0;
 };

 if (search.isSearching) {
 artists.forEach(artist => {
 artist._listRelevance =
 this._getEntitySearchScore(
 artist.name,
 artist.tracks,
 search.query,
 search.converted
 );
 });

 artists.sort(
 (a, b) =>
 (b._listRelevance || 0) -
 (a._listRelevance || 0)
 );
 } else {
 artists.sort(
 (a, b) => {
 let valueA;
 let valueB;

 if (
 cfg.field ===
 'tracksCount'
 ) {
 valueA =
 artistTrackCount(a);
 valueB =
 artistTrackCount(b);
 } else if (
 cfg.field ===
 'albumsCount'
 ) {
 valueA =
 artistAlbumCount(a);
 valueB =
 artistAlbumCount(b);
 } else {
 valueA =
 a.name || '';
 valueB =
 b.name || '';
 }

 return this._compareValues(
 valueA,
 valueB,
 cfg.order
 );
 }
 );
 }

 const header =
 this._createHeader(
 'library-list-columns-artists',
 [
 {
 i18n: 'col_index',
 text: '#',
 className: 'col-index'
 },
 {
 i18n: 'list_artist',
 text: 'Artist',
 className: 'col-title',
 sortField: 'artist',
 gridColumn: 'span 2'
 },
 {
 i18n: 'list_albums',
 text: 'Albums',
 className: 'col-artist',
 sortField: 'albumsCount'
 },
 {
 i18n: 'list_tracks',
 text: 'Tracks',
 className: 'col-album',
 sortField: 'tracksCount'
 },
 {
 i18n: 'list_releases',
 text: 'Releases',
 className: 'col-time'
 }
 ],
 'artists'
 );

 const body =
 this._createListStructure(
 container,
 header
 );

 artists.forEach(
 (artist, artistIndex) => {
 const row =
 document.createElement('div');

 row.className =
 'library-list-row library-list-columns-artists';

 row.dataset.artistId =
 artist.id;

 row.setAttribute(
 'draggable',
 'true'
 );

  const indexCell =
 document.createElement('div');

 indexCell.className =
 'col-index';

 indexCell.textContent =
 String(
 artistIndex + 1
 );

 const coverCell =
 document.createElement('div');

 coverCell.className =
 'library-list-cover-cell';

 const artworkPath =
 artist.artistArtworkThumbnailPath ||
 artist.artistArtworkPath ||
 artist.coverPath ||
 null;

 const cover =
 this._createCover(
 artworkPath,
 'artist',
 'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'
 );

 const playButton =
 this._createPlayButton(
 'artist_play'
 );

 cover.appendChild(
 playButton
 );

 coverCell.appendChild(
 cover
 );

 const nameCell =
 document.createElement('div');

 nameCell.className =
 'col-title';

 nameCell.textContent =
 artist.name;

 const albumsCell =
 document.createElement('div');

 albumsCell.className =
 'col-artist';

 albumsCell.textContent =
 String(
 artistAlbumCount(
 artist
 )
 );

 const tracksCell =
 document.createElement('div');

 tracksCell.className =
 'col-album';

 tracksCell.textContent =
 String(
 artistTrackCount(
 artist
 )
 );

 const releasesCell =
 document.createElement('div');

 releasesCell.className =
 'col-time';

 releasesCell.textContent =
 this._getArtistReleaseYears(
 artist
 );

  row.appendChild(
 indexCell
 );

 row.appendChild(
 coverCell
 );

 row.appendChild(
 nameCell
 );

 row.appendChild(
 albumsCell
 );

 row.appendChild(
 tracksCell
 );

 row.appendChild(
 releasesCell
 );

 playButton.addEventListener(
 'click',
 e => {
 e.stopPropagation();

 if (
 !window.State ||
 !Array.isArray(
 artist.tracks
 ) ||
 artist.tracks.length === 0
 ) {
 return;
 }

 const sourceId =
 `artist:${artist.id}`;

 if (
 window.PlaybackContext
 ) {
 window.PlaybackContext
 .beginArtist(
 sourceId
 );
 }

 window.State.playTrack(
 artist.tracks[0],
 false,
 sourceId,
 artist.tracks
 );
 }
 );

 row.addEventListener(
 'click',
 () => {
 this._openArtist(
 artist
 );
 }
 );

        row.addEventListener(
          'contextmenu',
          e => {
            e.preventDefault();
            e.stopPropagation();
            if (
              window.ContextMenu &&
              Array.isArray(
                artist.tracks
              ) &&
              artist.tracks.length > 0
            ) {
              window.ContextMenu.showTrackMenu(
                e,
                artist.tracks[0],
                artist.tracks,
                { type: 'artist', artist }
              );
            }
          }
        );

 body.appendChild(
 row
 );
 }
 );
 }

 _buildFolders(library) {
 const folderMap =
 new Map();

 const source =
 this._getSourceList(
 library
 );

 source.forEach(track => {
 if (
 !track ||
 !track.path
 ) {
 return;
 }

 const parts =
 String(track.path)
 .replace(/\\/g, '/')
 .split('/');

 parts.pop();

 const folderPath =
 parts.join('/');

 const folderName =
 parts[
 parts.length - 1
 ] || folderPath;

 if (!folderMap.has(folderPath)) {
 folderMap.set(
 folderPath,
 {
 name: folderName,
 path: folderPath,
 coverPath:
 track.coverPath ||
 null,
 tracks: []
 }
 );
 }

 const folder =
 folderMap.get(
 folderPath
 );

 folder.tracks.push(
 track
 );

 if (
 !folder.coverPath &&
 track.coverPath
 ) {
 folder.coverPath =
 track.coverPath;
 }
 });

 return Array.from(
 folderMap.values()
 );
 }

 _renderFolders(
 container,
 library
 ) {
 let folders =
 this._buildFolders(
 library
 );

 window.LibraryViews
 ?.updateHeaderInfo(
 folders.length
 );

 if (folders.length === 0) {
 this._renderEmpty(
 container,
 'no_folders_connected',
 'No music folders connected'
 );
 return;
 }

 const cfg =
 window.LibraryViews
 ?.sortConfig
 ?.folders || {
 field: 'folder',
 order: 'asc'
 };

 const search =
 this._getSearchData();

 if (search.isSearching) {
 folders.forEach(folder => {
 folder._listRelevance =
 this._getEntitySearchScore(
 folder.name,
 folder.tracks,
 search.query,
 search.converted
 );
 });

 folders.sort(
 (a, b) =>
 (b._listRelevance || 0) -
 (a._listRelevance || 0)
 );
 } else {
 folders.sort((a, b) => {
 const valueA =
 cfg.field === 'tracksCount'
 ? a.tracks.length
 : a.name;

 const valueB =
 cfg.field === 'tracksCount'
 ? b.tracks.length
 : b.name;

 return this._compareValues(
 valueA,
 valueB,
 cfg.order
 );
 });
 }

 const header =
 this._createHeader(
 'library-list-columns-folders',
 [
 {
 i18n: 'col_index',
 text: '#',
 className: 'col-index'
 },
 {
 i18n: 'list_folder',
 text: 'Folder',
 className: 'col-title',
 sortField: 'folder',
 gridColumn: '2 / 4'
 },
 {
 i18n: 'list_location',
 text: 'Location',
 className: 'col-artist',
 gridColumn: '4'
 },
 {
 i18n: 'list_albums',
 text: 'Albums',
 className: 'col-album',
 gridColumn: '5'
 },
 {
 i18n: 'list_tracks',
 text: 'Tracks',
 className: 'col-time',
 sortField: 'tracksCount',
 gridColumn: '6'
 }
 ],
 'folders'
 );

  const body =
 this._createListStructure(
 container,
 header
 );

 folders.forEach((folder, folderIndex) => {
 const row =
 document.createElement('div');

 row.className =
 'library-list-row library-list-columns-folders';

 row.setAttribute(
 'draggable',
 'true'
 );

  const indexCell =
 document.createElement('div');

 indexCell.className =
 'col-index';

 indexCell.textContent =
 String(
 folderIndex + 1
 );

 const coverCell =
 document.createElement('div');

 coverCell.className =
 'library-list-cover-cell';

 const cover =
 this._createCover(
 folder.coverPath,
 'folder',
 'M20 6h-8l-2-2H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V8c0-1.1-.9-2-2-2zm0 12H4V8h16v10z'
 );

 const playButton =
 this._createPlayButton(
 'list_play_folder'
 );

 cover.appendChild(
 playButton
 );
 coverCell.appendChild(
 cover
 );

 const nameCell =
 document.createElement('div');

 nameCell.className =
 'col-title';

 nameCell.textContent =
 folder.name;

 const pathCell =
 document.createElement('div');

 pathCell.className =
 'col-artist library-list-path';

 pathCell.textContent =
 folder.path;

 pathCell.setAttribute(
 'data-tooltip',
 folder.path
 );

 const albumsCell =
 document.createElement('div');
 albumsCell.className =
 'col-album';
 const folderAlbums =
 new Set();
 folder.tracks.forEach(track => {
 const albumTitle =
 String(
 track?.album || ''
 ).trim();
 if (albumTitle) {
 folderAlbums.add(
 albumTitle.toLowerCase()
 );
 }
 });
 albumsCell.textContent =
 String(
 folderAlbums.size
 );

 const tracksCell =
 document.createElement('div');
 tracksCell.className =
 'col-time';
 tracksCell.textContent =
 String(
 folder.tracks.length
 );

  row.appendChild(
 indexCell
 );

 row.appendChild(
 coverCell
 );
 row.appendChild(
 nameCell
 );
 row.appendChild(
 pathCell
 );
 row.appendChild(
 albumsCell
 );
 row.appendChild(
 tracksCell
 );

 playButton.addEventListener(
 'click',
 e => {
 e.stopPropagation();

 if (
 !window.State ||
 folder.tracks.length === 0
 ) {
 return;
 }

 const fullBaseList =
 window.Search
 ? window.Search
 .getBaseListForActiveNav()
 : window.state.library;

 window.State.playTrack(
 folder.tracks[0],
 false,
 window.state.activeNav,
 fullBaseList
 );
 }
 );

 row.addEventListener(
 'click',
 () => {
 window.LibraryViews
 ?.switchView(
 'tracks',
 folder.tracks
 );
 }
 );

        row.addEventListener(
          'contextmenu',
          e => {
            e.preventDefault();
            e.stopPropagation();
            if (
              window.ContextMenu &&
              folder.tracks.length > 0
            ) {
              window.ContextMenu.showTrackMenu(
                e,
                folder.tracks[0],
                folder.tracks,
                { type: 'folder', folder }
              );
            }
          }
        );

 body.appendChild(
 row
 );
 });
 }

 _renderEmpty(
 container,
 i18nKey,
 fallback
 ) {
 const empty =
 document.createElement('div');

 empty.className =
 'library-list-empty';

 const translated =
 window.i18n?.t(
 i18nKey
 );

 empty.textContent =
 translated &&
 translated !== i18nKey
 ? translated
 : fallback;

 container.appendChild(
 empty
 );
 }
}

window.LibraryListView =
 new LibraryListViewManager();