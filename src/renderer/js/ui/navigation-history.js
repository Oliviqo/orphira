/**
 * ORPHIRA - BASE NAVIGATION HISTORY
 *
 * История исключительно базовой навигации Workspace.
 *
 * Artist / Album НЕ являются history entries.
 * Их singleton lifecycle и MRU полностью принадлежат
 * EntitySurfaceManager.
 *
 * Queue также не входит в history.
 */
class NavigationHistoryManager {
 constructor() {
 this.stack = [];
 this.restoring = false;
 }

 captureSearchState() {
 const search =
 window.Search;
 const input =
 search?.inputEl ||
 document.getElementById(
 'search-input'
 );

 return {
 query:
 input?.value ||
 '',
 placeholder:
 input?.getAttribute(
 'placeholder'
 ) ||
 window.i18n?.t(
 'search'
 ) ||
 'Search track, artist, album...'
 };
 }

 _isAllowedEntry(entry) {
 if (
 !entry ||
 !entry.type
 ) {
 return false;
 }

 return (
 entry.type === 'library' ||
 entry.type === 'folder'
 );
 }

 push(entry) {
 if (
 !this._isAllowedEntry(
 entry
 )
 ) {
 return false;
 }

 const normalized = {
 ...entry,
 searchState:
 entry.searchState ||
 this.captureSearchState()
 };

 const previous =
 this.peek();

 if (
 previous &&
 previous.type ===
 normalized.type &&
 previous.libraryView ===
 normalized.libraryView &&
 previous.folderId ===
 normalized.folderId &&
 previous.searchState?.query ===
 normalized.searchState?.query
 ) {
 return false;
 }

 this.stack.push(
 normalized
 );

 return true;
 }

 replaceTop(entry) {
 if (
 !this._isAllowedEntry(
 entry
 )
 ) {
 return false;
 }

 const normalized = {
 ...entry,
 searchState:
 entry.searchState ||
 this.captureSearchState()
 };

 if (
 this.stack.length === 0
 ) {
 this.stack.push(
 normalized
 );
 } else {
 this.stack[
 this.stack.length - 1
 ] = normalized;
 }

 return true;
 }

 pop() {
 return (
 this.stack.pop() ||
 null
 );
 }

 peek() {
 return (
 this.stack.length > 0
 ? this.stack[
 this.stack.length - 1
 ]
 : null
 );
 }

 clear() {
 this.stack = [];
 }

 canGoBack() {
 return (
 this.stack.length > 0
 );
 }

 restoreSearchState(
 searchState,
 reapply = true
 ) {
 const search =
 window.Search;
 const input =
 search?.inputEl ||
 document.getElementById(
 'search-input'
 );

 if (!input) {
 return;
 }

 const query =
 searchState?.query ||
 '';

 input.value =
 query;

 if (
 search?._toggleClearButton
 ) {
 search._toggleClearButton(
 query.length > 0
 );
 }

 if (
 search?.syncContext
 ) {
 search.syncContext();
 }

 if (
 search?.hideHistoryDropdown
 ) {
 search.hideHistoryDropdown();
 }

 if (
 reapply &&
 search?.executeSearch
 ) {
 search.executeSearch(
 query
 );
 }
 }

 async back() {
 if (
 this.restoring ||
 window.EntitySurfaceManager
 ?.hasOpenSurfaces()
 ) {
 return false;
 }

 const destination =
 this.pop();

 if (!destination) {
 return false;
 }

 this.restoring = true;

 try {
 if (
 destination.type ===
 'library'
 ) {
 if (
 destination.libraryView &&
 window.LibraryViews
 ) {
 window.LibraryViews
 .switchView(
 destination.libraryView
 );
 }

 this.restoreSearchState(
 destination.searchState,
 true
 );

 const grid =
 document.getElementById(
 'library-grid-view'
 );

 if (
 grid &&
 Number.isFinite(
 Number(
 destination.libraryScrollTop
 )
 )
 ) {
 requestAnimationFrame(
 () => {
 grid.scrollTop =
 Number(
 destination.libraryScrollTop
 ) || 0;
 }
 );
 }

 return true;
 }

 if (
 destination.type ===
 'folder' &&
 window.FolderView
 ?.restoreNavigationState
 ) {
 await window.FolderView
 .restoreNavigationState(
 destination
 );

 this.restoreSearchState(
 destination.searchState,
 true
 );

 return true;
 }

 return false;
 } finally {
 this.restoring = false;
 }
 }
}

window.NavigationHistory =
 new NavigationHistoryManager();